package com.reqnox.execution.service;

import com.reqnox.request.entity.HttpMethodType;

import java.net.InetAddress;
import java.net.URI;
import java.time.Instant;
import java.util.Map;

/**
 * Transport abstraction for executing validated outbound HTTP/HTTPS requests.
 */
public interface HttpTransport {

    RawHttpResponse execute(TransportRequest request) throws Exception;

    record TransportRequest(
        HttpMethodType method,
        URI uri,
        InetAddress pinnedAddress,
        int port,
        Map<String, String> headers,
        byte[] body,
        int connectTimeoutMs,
        int readTimeoutMs,
        int maxResponseBytes
    ) {
    }

    record RawHttpResponse(
        int statusCode,
        Map<String, String> headers,
        byte[] body,
        String contentType,
        long responseSizeBytes,
        Instant sslCertificateExpiresAt
    ) {
    }
}
