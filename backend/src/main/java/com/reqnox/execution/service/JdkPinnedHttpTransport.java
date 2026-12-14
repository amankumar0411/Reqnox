package com.reqnox.execution.service;

import com.reqnox.exception.BadRequestException;
import org.springframework.stereotype.Component;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * JDK {@link HttpURLConnection}-backed transport that disables automatic redirects,
 * enforces strict size and timeout limits, validates TLS certificates, and pins
 * outbound socket connections directly to the SSRF-validated IP address.
 */
@Component
public class JdkPinnedHttpTransport implements HttpTransport {

    @Override
    public RawHttpResponse execute(TransportRequest request) throws Exception {
        URL url = request.uri().toURL();
        boolean isHttps = "https".equalsIgnoreCase(request.uri().getScheme());

        HttpURLConnection conn;
        if (isHttps) {
            HttpsURLConnection httpsConn = (HttpsURLConnection) url.openConnection(Proxy.NO_PROXY);
            httpsConn.setSSLSocketFactory(new PinnedSslSocketFactory(
                (SSLSocketFactory) SSLSocketFactory.getDefault(),
                request.pinnedAddress(),
                request.connectTimeoutMs()
            ));
            conn = httpsConn;
        } else {
            // For plain HTTP, connect directly to the validated IP while preserving Host header
            String ipHost = request.pinnedAddress() instanceof java.net.Inet6Address
                ? "[" + request.pinnedAddress().getHostAddress() + "]"
                : request.pinnedAddress().getHostAddress();
            URL ipUrl = URI.create(
                "http://" + ipHost + ":" + request.port() + buildFilePart(request.uri())
            ).toURL();
            conn = (HttpURLConnection) ipUrl.openConnection(Proxy.NO_PROXY);
            conn.setRequestProperty("Host", formatHostHeader(request.uri().getHost(), request.port(), false));
        }

        conn.setInstanceFollowRedirects(false);
        conn.setRequestMethod(request.method().name());
        conn.setConnectTimeout(request.connectTimeoutMs());
        conn.setReadTimeout(request.readTimeoutMs());
        conn.setUseCaches(false);

        if (request.headers() != null) {
            request.headers().forEach(conn::setRequestProperty);
        }

        if (request.body() != null && request.body().length > 0 && allowsBody(request.method().name())) {
            conn.setDoOutput(true);
            conn.setFixedLengthStreamingMode(request.body().length);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(request.body());
            }
        }

        try {
            int statusCode = conn.getResponseCode();
            Instant sslExpiry = extractSslExpiry(conn);
            Map<String, String> responseHeaders = extractHeaders(conn);
            String contentType = conn.getContentType();

            InputStream stream = statusCode >= 400 ? conn.getErrorStream() : conn.getInputStream();
            byte[] bodyBytes = readBounded(stream, request.maxResponseBytes());

            return new RawHttpResponse(
                statusCode,
                responseHeaders,
                bodyBytes,
                contentType,
                bodyBytes.length,
                sslExpiry
            );
        } finally {
            conn.disconnect();
        }
    }

    private byte[] readBounded(InputStream stream, int maxBytes) throws IOException {
        if (stream == null) {
            return new byte[0];
        }
        try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new BadRequestException(
                        "RESPONSE_TOO_LARGE",
                        "Response body exceeded maximum allowed limit of " + maxBytes + " bytes"
                    );
                }
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        }
    }

    private Map<String, String> extractHeaders(HttpURLConnection conn) {
        Map<String, String> headers = new LinkedHashMap<>();
        for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
            if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                headers.put(entry.getKey(), String.join(", ", entry.getValue()));
            }
        }
        return headers;
    }

    private Instant extractSslExpiry(HttpURLConnection conn) {
        if (conn instanceof HttpsURLConnection httpsConn) {
            try {
                Certificate[] certs = httpsConn.getServerCertificates();
                if (certs != null && certs.length > 0 && certs[0] instanceof X509Certificate x509) {
                    return x509.getNotAfter().toInstant();
                }
            } catch (Exception ignored) {
                return null;
            }
        }
        return null;
    }

    private boolean allowsBody(String method) {
        return "POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method) || "DELETE".equals(method);
    }

    private String buildFilePart(java.net.URI uri) {
        String path = (uri.getRawPath() == null || uri.getRawPath().isEmpty()) ? "/" : uri.getRawPath();
        return uri.getRawQuery() != null ? path + "?" + uri.getRawQuery() : path;
    }

    private String formatHostHeader(String host, int port, boolean https) {
        boolean defaultPort = (https && port == 443) || (!https && port == 80);
        return defaultPort ? host : host + ":" + port;
    }

    /**
     * Pins socket connections to the pre-validated IP address while keeping the original
     * hostname for TLS SNI and X.509 certificate verification (preventing DNS rebinding).
     */
    private static final class PinnedSslSocketFactory extends SSLSocketFactory {

        private final SSLSocketFactory delegate;
        private final InetAddress pinnedAddress;
        private final int connectTimeoutMs;

        PinnedSslSocketFactory(SSLSocketFactory delegate, InetAddress pinnedAddress, int connectTimeoutMs) {
            this.delegate = delegate;
            this.pinnedAddress = pinnedAddress;
            this.connectTimeoutMs = connectTimeoutMs;
        }

        @Override
        public String[] getDefaultCipherSuites() {
            return delegate.getDefaultCipherSuites();
        }

        @Override
        public String[] getSupportedCipherSuites() {
            return delegate.getSupportedCipherSuites();
        }

        @Override
        public Socket createSocket(Socket s, String host, int port, boolean autoClose) throws IOException {
            return delegate.createSocket(s, host, port, autoClose);
        }

        @Override
        public Socket createSocket(String host, int port) throws IOException {
            return connectPinned(host, port);
        }

        @Override
        public Socket createSocket(String host, int port, InetAddress localHost, int localPort) throws IOException {
            return connectPinned(host, port);
        }

        @Override
        public Socket createSocket(InetAddress host, int port) throws IOException {
            return connectPinned(host.getHostName(), port);
        }

        @Override
        public Socket createSocket(InetAddress address, int port, InetAddress localAddress, int localPort) throws IOException {
            return connectPinned(address.getHostName(), port);
        }

        private Socket connectPinned(String originalHost, int port) throws IOException {
            Socket raw = new Socket();
            raw.connect(new InetSocketAddress(pinnedAddress, port), connectTimeoutMs);
            SSLSocket sslSocket = (SSLSocket) delegate.createSocket(raw, originalHost, port, true);
            sslSocket.startHandshake();
            return sslSocket;
        }
    }
}
