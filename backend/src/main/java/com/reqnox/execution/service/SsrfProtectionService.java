package com.reqnox.execution.service;

import com.reqnox.exception.SsrfBlockedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;

/**
 * Enforces strict SSRF defenses: protocol allowlist, URL safety checks, private/loopback/link-local
 * /cloud-metadata IP blocking, and pre-connection DNS resolution for DNS-rebinding prevention.
 */
@Service
public class SsrfProtectionService {

    private static final Set<String> ALLOWED_SCHEMES = Set.of("http", "https");

    private static final Set<String> BLOCKED_HOSTNAMES = Set.of(
        "localhost",
        "localhost.localdomain",
        "metadata.google.internal",
        "metadata.goog",
        "metadata",
        "instance-data"
    );

    private final DnsResolver dnsResolver;

    @Autowired
    public SsrfProtectionService() {
        this(InetAddress::getAllByName);
    }

    public SsrfProtectionService(DnsResolver dnsResolver) {
        this.dnsResolver = dnsResolver;
    }

    /**
     * Validates a target URL and resolves its safe public destination IP address.
     *
     * @param rawUrl target HTTP/HTTPS URL
     * @return validated URI and pinned public {@link InetAddress}
     */
    public ValidatedDestination validateAndResolve(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new SsrfBlockedException("Target URL must not be blank");
        }
        URI uri;
        try {
            uri = URI.create(rawUrl.trim());
        } catch (IllegalArgumentException ex) {
            throw new SsrfBlockedException("Invalid target URL syntax");
        }

        String scheme = uri.getScheme();
        if (scheme == null || !ALLOWED_SCHEMES.contains(scheme.toLowerCase(Locale.ROOT))) {
            throw new SsrfBlockedException("Only HTTP and HTTPS protocols are permitted");
        }

        if (uri.getRawUserInfo() != null) {
            throw new SsrfBlockedException("Embedded credentials in URLs are not permitted");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new SsrfBlockedException("Target URL must contain a valid host");
        }

        String normalizedHost = host.toLowerCase(Locale.ROOT);
        if (normalizedHost.endsWith(".")) {
            normalizedHost = normalizedHost.substring(0, normalizedHost.length() - 1);
        }

        if (BLOCKED_HOSTNAMES.contains(normalizedHost) || normalizedHost.endsWith(".localhost") || normalizedHost.endsWith(".internal")) {
            throw new SsrfBlockedException("Access to local or internal hostnames is blocked: " + host);
        }

        InetAddress[] addresses;
        try {
            addresses = dnsResolver.resolveAll(normalizedHost);
        } catch (UnknownHostException ex) {
            throw new SsrfBlockedException("Unable to resolve host: " + host);
        }

        if (addresses == null || addresses.length == 0) {
            throw new SsrfBlockedException("DNS resolution returned no addresses for host: " + host);
        }

        for (InetAddress address : addresses) {
            if (isBlockedAddress(address)) {
                throw new SsrfBlockedException(
                    "Target host resolves to a restricted or non-public network address"
                );
            }
        }

        int port = uri.getPort();
        if (port == -1) {
            port = "https".equalsIgnoreCase(scheme) ? 443 : 80;
        } else if (port < 1 || port > 65535) {
            throw new SsrfBlockedException("Invalid target port");
        }

        return new ValidatedDestination(uri, normalizedHost, port, addresses[0]);
    }

    public boolean isBlockedAddress(InetAddress address) {
        if (address.isAnyLocalAddress()
            || address.isLoopbackAddress()
            || address.isLinkLocalAddress()
            || address.isSiteLocalAddress()
            || address.isMulticastAddress()) {
            return true;
        }

        byte[] raw = address.getAddress();
        if (address instanceof Inet4Address || raw.length == 4) {
            return isBlockedIpv4(raw);
        }
        if (address instanceof Inet6Address) {
            return isBlockedIpv6(raw);
        }
        return true;
    }

    private boolean isBlockedIpv4(byte[] bytes) {
        int b0 = bytes[0] & 0xFF;
        int b1 = bytes[1] & 0xFF;
        int b2 = bytes[2] & 0xFF;

        // 0.0.0.0/8 ("This" network)
        if (b0 == 0) return true;
        // 10.0.0.0/8 (Private)
        if (b0 == 10) return true;
        // 100.64.0.0/10 (Carrier-Grade NAT / Shared Address Space)
        if (b0 == 100 && b1 >= 64 && b1 <= 127) return true;
        // 127.0.0.0/8 (Loopback)
        if (b0 == 127) return true;
        // 169.254.0.0/16 (Link-local & Cloud Metadata 169.254.169.254)
        if (b0 == 169 && b1 == 254) return true;
        // 172.16.0.0/12 (Private)
        if (b0 == 172 && b1 >= 16 && b1 <= 31) return true;
        // 192.0.0.0/24 (IETF Protocol Assignments) & 192.0.2.0/24 (TEST-NET-1)
        if (b0 == 192 && b1 == 0 && (b2 == 0 || b2 == 2)) return true;
        // 192.168.0.0/16 (Private)
        if (b0 == 192 && b1 == 168) return true;
        // 198.18.0.0/15 (Benchmarking)
        if (b0 == 198 && (b1 == 18 || b1 == 19)) return true;
        // 198.51.100.0/24 (TEST-NET-2) & 203.0.113.0/24 (TEST-NET-3)
        if ((b0 == 198 && b1 == 51 && b2 == 100) || (b0 == 203 && b1 == 0 && b2 == 113)) return true;
        // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast)
        return b0 >= 224;
    }

    private boolean isBlockedIpv6(byte[] bytes) {
        int first = bytes[0] & 0xFF;
        int second = bytes[1] & 0xFF;

        // Unique Local Addresses fc00::/7
        if ((first & 0xFE) == 0xFC) {
            return true;
        }
        // Link-local fe80::/10
        if (first == 0xFE && (second & 0xC0) == 0x80) {
            return true;
        }
        // Unspecified :: or Loopback ::1
        boolean allZeroPrefix = true;
        for (int i = 0; i < 15; i++) {
            if (bytes[i] != 0) {
                allZeroPrefix = false;
                break;
            }
        }
        if (allZeroPrefix && (bytes[15] == 0 || bytes[15] == 1)) {
            return true;
        }
        // IPv4-mapped IPv6 ::ffff:0:0/96
        boolean isIpv4Mapped = true;
        for (int i = 0; i < 10; i++) {
            if (bytes[i] != 0) {
                isIpv4Mapped = false;
                break;
            }
        }
        if (isIpv4Mapped && (bytes[10] & 0xFF) == 0xFF && (bytes[11] & 0xFF) == 0xFF) {
            return isBlockedIpv4(Arrays.copyOfRange(bytes, 12, 16));
        }
        return false;
    }

    @FunctionalInterface
    public interface DnsResolver {
        InetAddress[] resolveAll(String host) throws UnknownHostException;
    }

    public record ValidatedDestination(URI uri, String host, int port, InetAddress address) {
        public String originKey() {
            return uri.getScheme().toLowerCase(Locale.ROOT) + "://" + host + ":" + port;
        }
    }
}
