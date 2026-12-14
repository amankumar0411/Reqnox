package com.reqnox.execution;

import com.reqnox.exception.SsrfBlockedException;
import com.reqnox.execution.service.SsrfProtectionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.net.InetAddress;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SsrfProtectionServiceTest {

    @ParameterizedTest
    @ValueSource(strings = {
        "http://localhost:8080/health",
        "http://127.0.0.1/admin",
        "http://127.0.1.1:3306",
        "http://0.0.0.0:8080",
        "http://10.0.0.5/internal",
        "http://172.16.0.10/secret",
        "http://192.168.1.1/router",
        "http://169.254.169.254/latest/meta-data/",
        "http://100.64.0.1/cgnat",
        "http://[::1]:8080/",
        "http://[fc00::1]/",
        "http://[fe80::1]/",
        "http://[::ffff:127.0.0.1]/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "file:///etc/passwd",
        "ftp://example.com/file",
        "https://user:pass@example.com/api"
    })
    void shouldBlockUnsafeAndInternalDestinations(String targetUrl) {
        SsrfProtectionService service = new SsrfProtectionService(host -> {
            if ("metadata.google.internal".equals(host)) {
                return new InetAddress[]{InetAddress.getByAddress(host, new byte[]{(byte) 169, (byte) 254, (byte) 169, (byte) 254})};
            }
            return InetAddress.getAllByName(host);
        });

        assertThatThrownBy(() -> service.validateAndResolve(targetUrl))
            .isInstanceOf(SsrfBlockedException.class);
    }

    @Test
    void shouldAllowPublicIpAndPinResolvedDestination() throws Exception {
        InetAddress publicIp = InetAddress.getByAddress("api.reqnox.io", new byte[]{93, (byte) 184, (byte) 216, 34});
        SsrfProtectionService service = new SsrfProtectionService(host -> new InetAddress[]{publicIp});

        SsrfProtectionService.ValidatedDestination dest = service.validateAndResolve("https://api.reqnox.io/v1/health");

        assertThat(dest.host()).isEqualTo("api.reqnox.io");
        assertThat(dest.port()).isEqualTo(443);
        assertThat(dest.address()).isEqualTo(publicIp);
    }

    @Test
    void shouldBlockDnsRebindingIfAnyResolvedIpIsPrivate() throws Exception {
        InetAddress publicIp = InetAddress.getByAddress("rebind.test", new byte[]{93, (byte) 184, (byte) 216, 34});
        InetAddress privateIp = InetAddress.getByAddress("rebind.test", new byte[]{10, 0, 0, 1});
        SsrfProtectionService service = new SsrfProtectionService(host -> new InetAddress[]{publicIp, privateIp});

        assertThatThrownBy(() -> service.validateAndResolve("https://rebind.test/api"))
            .isInstanceOf(SsrfBlockedException.class);
    }
}
