package com.reqnox.execution.service;

import com.reqnox.environment.service.EnvironmentService;
import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.SsrfBlockedException;
import com.reqnox.execution.dto.AssertionResultDto;
import com.reqnox.execution.dto.ExecuteRequestDto;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionErrorCategory;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.entity.ApiRequest;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.request.service.ApiRequestService;
import com.reqnox.security.RateLimitService;
import com.reqnox.settings.entity.UserSettings;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.util.SecretRedactor;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import javax.net.ssl.SSLException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Semaphore;

/**
 * Executes manual and monitored HTTP requests with strict SSRF protection,
 * redirect revalidation, secret redaction, assertion evaluation, and execution persistence.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class HttpExecutionService {

    private static final Set<Integer> REDIRECT_STATUSES = Set.of(301, 302, 303, 307, 308);

    private final SsrfProtectionService ssrfProtectionService;
    private final HttpTransport httpTransport;
    private final AssertionEvaluator assertionEvaluator;
    private final EnvironmentService environmentService;
    private final ApiRequestService apiRequestService;
    private final ExecutionRepository executionRepository;
    private final WorkspaceService workspaceService;
    private final UserService userService;
    private final UserSettingsService userSettingsService;
    private final RateLimitService rateLimitService;
    private final JsonMapper jsonMapper;

    @Value("${reqnox.rate-limit.execution.requests-per-minute:60}")
    private int maxExecutionsPerMinute;

    @Value("${reqnox.rate-limit.execution.max-concurrent-per-user:5}")
    private int maxConcurrentPerUser;

    @Value("${reqnox.execution.connect-timeout-ms:5000}")
    private int connectTimeoutMs;

    @Value("${reqnox.execution.default-read-timeout-ms:10000}")
    private int defaultReadTimeoutMs;

    @Value("${reqnox.execution.max-read-timeout-ms:30000}")
    private int maxReadTimeoutMs;

    @Value("${reqnox.execution.max-request-body-bytes:2097152}")
    private int maxRequestBodyBytes;

    @Value("${reqnox.execution.max-response-body-bytes:5242880}")
    private int maxResponseBodyBytes;

    @Value("${reqnox.execution.max-redirects:5}")
    private int maxRedirects;

    @Value("${reqnox.execution.store-response-body-by-default:false}")
    private boolean storeResponseBodyByDefault;

    @Value("${reqnox.execution.max-stored-response-chars:8192}")
    private int maxStoredResponseChars;

    public ExecutionResponse executeAdHoc(UUID userId, ExecuteRequestDto dto) {
        rateLimitService.checkRateLimit("exec:" + userId, maxExecutionsPerMinute);
        Semaphore slot = rateLimitService.acquireConcurrencySlot("exec-slot:" + userId, maxConcurrentPerUser);
        try {
            Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(dto.workspaceId(), userId);
            return executeInternal(
                userId,
                workspace,
                null,
                null,
                ExecutionType.MANUAL,
                dto
            );
        } finally {
            slot.release();
        }
    }

    public ExecutionResponse executeSavedRequest(
        UUID userId,
        UUID requestId,
        UUID environmentId,
        Boolean captureResponseBody
    ) {
        rateLimitService.checkRateLimit("exec:" + userId, maxExecutionsPerMinute);
        Semaphore slot = rateLimitService.acquireConcurrencySlot("exec-slot:" + userId, maxConcurrentPerUser);
        try {
            ApiRequest saved = apiRequestService.requireOwnedRequest(requestId, userId);
            RequestAuthConfigDto authConfig = apiRequestService.decryptAuthConfig(saved);

            ExecuteRequestDto dto = new ExecuteRequestDto(
                saved.getWorkspace().getId(),
                environmentId,
                saved.getName(),
                saved.getMethod(),
                saved.getUrl(),
                saved.getBodyType(),
                saved.getRawBody(),
                null,
                saved.getAuthType(),
                authConfig,
                saved.getTimeoutMs(),
                saved.isFollowRedirects(),
                captureResponseBody,
                saved.getHeaders().stream()
                    .map(h -> new KeyValueDto(h.getHeaderKey(), h.getHeaderValue(), h.isEnabled()))
                    .toList(),
                saved.getParameters().stream()
                    .map(p -> new KeyValueDto(p.getParamKey(), p.getParamValue(), p.isEnabled()))
                    .toList(),
                saved.getAssertions().stream()
                    .map(a -> new AssertionDto(a.getAssertionType(), a.getTarget(), a.getExpectedValue(), a.isEnabled()))
                    .toList()
            );

            return executeInternal(
                userId,
                saved.getWorkspace(),
                saved.getId(),
                null,
                ExecutionType.MANUAL,
                dto
            );
        } finally {
            slot.release();
        }
    }

    /**
     * Internal execution entry point used by both manual executions and the monitoring engine.
     */
    public ExecutionResponse executeInternal(
        UUID userId,
        Workspace workspace,
        UUID requestId,
        UUID monitorId,
        ExecutionType executionType,
        ExecuteRequestDto dto
    ) {
        User owner = userService.findEntityById(userId);
        UserSettings userSettings = userSettingsService.getSettingsEntity(userId);
        Map<String, String> envVars = environmentService.resolveVariablesMap(dto.environmentId(), userId);

        String substitutedUrl = environmentService.substitute(dto.url(), envVars);
        Map<String, String> headers = buildHeaders(dto, envVars);
        String finalUrl = appendQueryParameters(substitutedUrl, dto, envVars);
        byte[] requestBody = buildRequestBody(dto, envVars, headers);

        if (requestBody.length > maxRequestBodyBytes) {
            throw new BadRequestException(
                "REQUEST_BODY_TOO_LARGE",
                "Request body exceeds maximum allowed size of " + maxRequestBodyBytes + " bytes"
            );
        }

        int effectiveTimeoutMs = resolveTimeout(dto.timeoutMs(), userSettings);
        boolean followRedirects = dto.followRedirects() != null
            ? dto.followRedirects()
            : (userSettings == null || userSettings.isFollowRedirects());

        String authInjectedHeader = resolveAuthInjectedHeaderName(dto);
        Instant executedAt = Instant.now();
        long startNanos = System.nanoTime();

        HttpTransport.RawHttpResponse rawResponse = null;
        ExecutionErrorCategory errorCategory = ExecutionErrorCategory.NONE;
        String errorMessage = null;
        boolean timedOut = false;
        String effectiveTargetUrl = finalUrl;

        try {
            rawResponse = executeWithValidatedRedirects(
                dto.method(),
                finalUrl,
                headers,
                requestBody,
                effectiveTimeoutMs,
                followRedirects,
                authInjectedHeader
            );
        } catch (SsrfBlockedException ex) {
            errorCategory = ExecutionErrorCategory.SSRF_BLOCKED;
            errorMessage = ex.getMessage();
            if (executionType == ExecutionType.MANUAL) {
                persistFailedExecution(owner, workspace, requestId, monitorId, executionType, dto,
                    effectiveTargetUrl, elapsedMs(startNanos), errorCategory, errorMessage, false, executedAt);
                throw ex;
            }
        } catch (SocketTimeoutException ex) {
            timedOut = true;
            errorCategory = ExecutionErrorCategory.TIMEOUT;
            errorMessage = "Request timed out after " + effectiveTimeoutMs + " ms";
        } catch (UnknownHostException ex) {
            errorCategory = ExecutionErrorCategory.DNS_ERROR;
            errorMessage = "DNS resolution failed: " + ex.getMessage();
        } catch (ConnectException ex) {
            errorCategory = ExecutionErrorCategory.CONNECTION_REFUSED;
            errorMessage = "Connection refused: " + ex.getMessage();
        } catch (SSLException ex) {
            errorCategory = ExecutionErrorCategory.TLS_ERROR;
            errorMessage = "TLS handshake/certificate validation failed: " + ex.getMessage();
        } catch (BadRequestException ex) {
            errorCategory = "RESPONSE_TOO_LARGE".equals(ex.getErrorCode())
                ? ExecutionErrorCategory.RESPONSE_TOO_LARGE
                : ExecutionErrorCategory.UNKNOWN;
            errorMessage = ex.getMessage();
        } catch (Exception ex) {
            errorCategory = ExecutionErrorCategory.UNKNOWN;
            errorMessage = ex.getMessage() != null ? ex.getMessage() : "Execution failed";
        }

        long durationMs = elapsedMs(startNanos);
        log.debug("Executed {} {} -> status={} time={}ms headers={}",
            dto.method(), effectiveTargetUrl,
            rawResponse != null ? rawResponse.statusCode() : "ERR",
            durationMs,
            SecretRedactor.redactHeaders(headers));

        if (rawResponse == null) {
            Execution failedEntity = persistFailedExecution(
                owner, workspace, requestId, monitorId, executionType, dto,
                effectiveTargetUrl, durationMs, errorCategory, errorMessage, timedOut, executedAt
            );
            return new ExecutionResponse(
                failedEntity.getId(), requestId, monitorId, executionType,
                dto.method(), effectiveTargetUrl, null, false, durationMs, 0L, null,
                Map.of(), null, List.of(), 0, 0, errorCategory, errorMessage, timedOut, null, executedAt
            );
        }

        String responseBodyStr = new String(rawResponse.body(), StandardCharsets.UTF_8);
        List<AssertionResultDto> assertionResults = assertionEvaluator.evaluate(
            dto.assertions(),
            rawResponse.statusCode(),
            durationMs,
            rawResponse.headers(),
            responseBodyStr
        );

        int passedCount = (int) assertionResults.stream().filter(AssertionResultDto::passed).count();
        int failedCount = assertionResults.size() - passedCount;

        boolean overallSuccess;
        if (!assertionResults.isEmpty()) {
            overallSuccess = failedCount == 0;
            if (!overallSuccess) {
                errorCategory = ExecutionErrorCategory.ASSERTION_FAILED;
                errorMessage = failedCount + " assertion(s) failed";
            }
        } else {
            overallSuccess = rawResponse.statusCode() >= 200 && rawResponse.statusCode() < 400;
            if (!overallSuccess) {
                errorCategory = ExecutionErrorCategory.HTTP_ERROR;
                errorMessage = "HTTP status " + rawResponse.statusCode();
            }
        }

        boolean shouldStoreBody = Boolean.TRUE.equals(dto.captureResponseBody())
            || (dto.captureResponseBody() == null && (storeResponseBodyByDefault || (userSettings != null && userSettings.isSaveResponseBody())));

        Map<String, String> redactedRespHeaders = SecretRedactor.redactHeaders(rawResponse.headers());
        String storedBody = shouldStoreBody
            ? SecretRedactor.redactBody(responseBodyStr, maxStoredResponseChars)
            : null;

        Execution saved = executionRepository.save(Execution.builder()
            .workspace(workspace)
            .owner(owner)
            .requestId(requestId)
            .monitorId(monitorId)
            .executionType(executionType)
            .requestName(dto.requestName())
            .method(dto.method())
            .targetUrl(effectiveTargetUrl)
            .statusCode(rawResponse.statusCode())
            .success(overallSuccess)
            .responseTimeMs(durationMs)
            .responseSizeBytes(rawResponse.responseSizeBytes())
            .contentType(rawResponse.contentType())
            .responseHeadersJson(toJsonSafe(redactedRespHeaders))
            .responseBody(storedBody)
            .assertionsPassed(passedCount)
            .assertionsFailed(failedCount)
            .assertionsResultJson(assertionResults.isEmpty() ? null : toJsonSafe(assertionResults))
            .errorCategory(errorCategory)
            .errorMessage(truncate(errorMessage, 1000))
            .timedOut(false)
            .executedAt(executedAt)
            .build());

        return new ExecutionResponse(
            saved.getId(),
            requestId,
            monitorId,
            executionType,
            dto.method(),
            effectiveTargetUrl,
            rawResponse.statusCode(),
            overallSuccess,
            durationMs,
            rawResponse.responseSizeBytes(),
            rawResponse.contentType(),
            rawResponse.headers(),
            responseBodyStr,
            assertionResults,
            passedCount,
            failedCount,
            errorCategory,
            errorMessage,
            false,
            rawResponse.sslCertificateExpiresAt(),
            executedAt
        );
    }

    private HttpTransport.RawHttpResponse executeWithValidatedRedirects(
        HttpMethodType method,
        String initialUrl,
        Map<String, String> initialHeaders,
        byte[] body,
        int readTimeoutMs,
        boolean followRedirects,
        String authInjectedHeader
    ) throws Exception {
        String currentUrl = initialUrl;
        HttpMethodType currentMethod = method;
        byte[] currentBody = body;
        Map<String, String> currentHeaders = new LinkedHashMap<>(initialHeaders);

        SsrfProtectionService.ValidatedDestination firstDest = ssrfProtectionService.validateAndResolve(currentUrl);
        String originalOrigin = firstDest.originKey();
        SsrfProtectionService.ValidatedDestination currentDest = firstDest;

        for (int hop = 0; hop <= maxRedirects; hop++) {
            HttpTransport.RawHttpResponse response = httpTransport.execute(new HttpTransport.TransportRequest(
                currentMethod,
                currentDest.uri(),
                currentDest.address(),
                currentDest.port(),
                Map.copyOf(currentHeaders),
                currentBody,
                connectTimeoutMs,
                readTimeoutMs,
                maxResponseBodyBytes
            ));

            if (!followRedirects || !REDIRECT_STATUSES.contains(response.statusCode())) {
                return response;
            }

            String location = findHeaderIgnoreCase(response.headers(), "Location");
            if (location == null || location.isBlank()) {
                return response;
            }
            if (hop == maxRedirects) {
                throw new BadRequestException("TOO_MANY_REDIRECTS", "Exceeded maximum redirect limit of " + maxRedirects);
            }

            URI nextUri = currentDest.uri().resolve(location.trim());
            currentDest = ssrfProtectionService.validateAndResolve(nextUri.toString());
            currentUrl = currentDest.uri().toString();

            // Never forward sensitive credentials across different origins
            if (!originalOrigin.equals(currentDest.originKey())) {
                stripSensitiveHeaders(currentHeaders, authInjectedHeader);
            }

            if (response.statusCode() == 301 || response.statusCode() == 302 || response.statusCode() == 303) {
                if (currentMethod != HttpMethodType.GET && currentMethod != HttpMethodType.HEAD) {
                    currentMethod = HttpMethodType.GET;
                    currentBody = new byte[0];
                }
            }
        }
        throw new IllegalStateException("Redirect loop exited unexpectedly");
    }

    private Map<String, String> buildHeaders(ExecuteRequestDto dto, Map<String, String> envVars) {
        Map<String, String> headers = new LinkedHashMap<>();
        if (dto.headers() != null) {
            for (KeyValueDto h : dto.headers()) {
                if (!Boolean.FALSE.equals(h.enabled()) && h.key() != null && !h.key().isBlank()) {
                    headers.put(
                        environmentService.substitute(h.key().trim(), envVars),
                        environmentService.substitute(h.value() != null ? h.value() : "", envVars)
                    );
                }
            }
        }

        AuthType authType = dto.authType() != null ? dto.authType() : AuthType.NONE;
        RequestAuthConfigDto auth = dto.authConfig();
        if (auth != null) {
            switch (authType) {
                case BASIC -> {
                    String u = environmentService.substitute(nullToEmpty(auth.username()), envVars);
                    String p = environmentService.substitute(nullToEmpty(auth.password()), envVars);
                    String encoded = Base64.getEncoder().encodeToString((u + ":" + p).getBytes(StandardCharsets.UTF_8));
                    headers.put("Authorization", "Basic " + encoded);
                }
                case BEARER -> {
                    String token = environmentService.substitute(nullToEmpty(auth.token()), envVars);
                    headers.put("Authorization", "Bearer " + token);
                }
                case API_KEY -> {
                    if (!"QUERY".equalsIgnoreCase(auth.addTo())) {
                        String keyName = environmentService.substitute(nullToEmpty(auth.keyName()), envVars);
                        String keyValue = environmentService.substitute(nullToEmpty(auth.keyValue()), envVars);
                        if (!keyName.isBlank()) {
                            headers.put(keyName, keyValue);
                        }
                    }
                }
                case CUSTOM_HEADER -> {
                    String headerName = environmentService.substitute(nullToEmpty(auth.headerName()), envVars);
                    String headerValue = environmentService.substitute(nullToEmpty(auth.headerValue()), envVars);
                    if (!headerName.isBlank()) {
                        headers.put(headerName, headerValue);
                    }
                }
                case NONE -> { }
            }
        }
        return headers;
    }

    private String appendQueryParameters(String baseUrl, ExecuteRequestDto dto, Map<String, String> envVars) {
        List<KeyValueDto> params = dto.parameters();
        boolean hasApiKeyQuery = dto.authType() == AuthType.API_KEY
            && dto.authConfig() != null
            && "QUERY".equalsIgnoreCase(dto.authConfig().addTo())
            && dto.authConfig().keyName() != null
            && !dto.authConfig().keyName().isBlank();

        if ((params == null || params.isEmpty()) && !hasApiKeyQuery) {
            return baseUrl;
        }

        StringBuilder sb = new StringBuilder(baseUrl);
        boolean hasQuery = baseUrl.contains("?");
        if (params != null) {
            for (KeyValueDto p : params) {
                if (Boolean.FALSE.equals(p.enabled()) || p.key() == null || p.key().isBlank()) {
                    continue;
                }
                sb.append(hasQuery ? '&' : '?');
                hasQuery = true;
                String k = environmentService.substitute(p.key().trim(), envVars);
                String v = environmentService.substitute(nullToEmpty(p.value()), envVars);
                sb.append(URLEncoder.encode(k, StandardCharsets.UTF_8))
                    .append('=')
                    .append(URLEncoder.encode(v, StandardCharsets.UTF_8));
            }
        }

        if (hasApiKeyQuery) {
            sb.append(hasQuery ? '&' : '?');
            String k = environmentService.substitute(dto.authConfig().keyName().trim(), envVars);
            String v = environmentService.substitute(nullToEmpty(dto.authConfig().keyValue()), envVars);
            sb.append(URLEncoder.encode(k, StandardCharsets.UTF_8))
                .append('=')
                .append(URLEncoder.encode(v, StandardCharsets.UTF_8));
        }

        return sb.toString();
    }

    private byte[] buildRequestBody(
        ExecuteRequestDto dto,
        Map<String, String> envVars,
        Map<String, String> headers
    ) {
        BodyType bodyType = dto.bodyType() != null ? dto.bodyType() : BodyType.NONE;
        if (bodyType == BodyType.NONE) {
            return new byte[0];
        }

        if (bodyType == BodyType.MULTIPART && dto.multipartParts() != null && !dto.multipartParts().isEmpty()) {
            String boundary = "----ReqnoxBoundary" + UUID.randomUUID().toString().replace("-", "");
            putHeaderIfAbsent(headers, "Content-Type", "multipart/form-data; boundary=" + boundary);
            StringBuilder mp = new StringBuilder();
            for (ExecuteRequestDto.MultipartPartDto part : dto.multipartParts()) {
                mp.append("--").append(boundary).append("\r\n");
                mp.append("Content-Disposition: form-data; name=\"").append(part.name()).append("\"");
                if (part.filename() != null && !part.filename().isBlank()) {
                    mp.append("; filename=\"").append(part.filename()).append("\"");
                }
                mp.append("\r\n");
                if (part.contentType() != null && !part.contentType().isBlank()) {
                    mp.append("Content-Type: ").append(part.contentType()).append("\r\n");
                }
                mp.append("\r\n");
                mp.append(environmentService.substitute(nullToEmpty(part.value()), envVars)).append("\r\n");
            }
            mp.append("--").append(boundary).append("--\r\n");
            return mp.toString().getBytes(StandardCharsets.UTF_8);
        }

        String substituted = environmentService.substitute(nullToEmpty(dto.rawBody()), envVars);
        switch (bodyType) {
            case JSON -> putHeaderIfAbsent(headers, "Content-Type", "application/json");
            case XML -> putHeaderIfAbsent(headers, "Content-Type", "application/xml");
            case TEXT -> putHeaderIfAbsent(headers, "Content-Type", "text/plain; charset=UTF-8");
            case FORM_URLENCODED -> putHeaderIfAbsent(headers, "Content-Type", "application/x-www-form-urlencoded");
            default -> { }
        }
        return substituted.getBytes(StandardCharsets.UTF_8);
    }

    private Execution persistFailedExecution(
        User owner,
        Workspace workspace,
        UUID requestId,
        UUID monitorId,
        ExecutionType executionType,
        ExecuteRequestDto dto,
        String targetUrl,
        long durationMs,
        ExecutionErrorCategory errorCategory,
        String errorMessage,
        boolean timedOut,
        Instant executedAt
    ) {
        return executionRepository.save(Execution.builder()
            .workspace(workspace)
            .owner(owner)
            .requestId(requestId)
            .monitorId(monitorId)
            .executionType(executionType)
            .requestName(dto.requestName())
            .method(dto.method())
            .targetUrl(truncate(targetUrl, 2048))
            .statusCode(null)
            .success(false)
            .responseTimeMs(durationMs)
            .responseSizeBytes(0L)
            .assertionsPassed(0)
            .assertionsFailed(0)
            .errorCategory(errorCategory)
            .errorMessage(truncate(errorMessage, 1000))
            .timedOut(timedOut)
            .executedAt(executedAt)
            .build());
    }

    private int resolveTimeout(Integer requestedTimeoutMs, UserSettings settings) {
        int base = requestedTimeoutMs != null
            ? requestedTimeoutMs
            : (settings != null ? settings.getDefaultTimeoutMs() : defaultReadTimeoutMs);
        return Math.max(500, Math.min(maxReadTimeoutMs, base));
    }

    private String resolveAuthInjectedHeaderName(ExecuteRequestDto dto) {
        if (dto.authType() == null || dto.authConfig() == null) {
            return null;
        }
        return switch (dto.authType()) {
            case BASIC, BEARER -> "Authorization";
            case API_KEY -> "QUERY".equalsIgnoreCase(dto.authConfig().addTo()) ? null : dto.authConfig().keyName();
            case CUSTOM_HEADER -> dto.authConfig().headerName();
            case NONE -> null;
        };
    }

    private void stripSensitiveHeaders(Map<String, String> headers, String authInjectedHeader) {
        headers.entrySet().removeIf(entry -> {
            String key = entry.getKey().toLowerCase(Locale.ROOT);
            return key.equals("authorization")
                || key.equals("proxy-authorization")
                || key.equals("cookie")
                || (authInjectedHeader != null && key.equals(authInjectedHeader.toLowerCase(Locale.ROOT)));
        });
    }

    private void putHeaderIfAbsent(Map<String, String> headers, String name, String value) {
        boolean exists = headers.keySet().stream().anyMatch(k -> k.equalsIgnoreCase(name));
        if (!exists) {
            headers.put(name, value);
        }
    }

    private String findHeaderIgnoreCase(Map<String, String> headers, String target) {
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey().equalsIgnoreCase(target)) {
                return entry.getValue();
            }
        }
        return null;
    }

    private long elapsedMs(long startNanos) {
        return Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
    }

    private String toJsonSafe(Object value) {
        try {
            return jsonMapper.writeValueAsString(value);
        } catch (Exception ex) {
            return null;
        }
    }

    private String nullToEmpty(String s) {
        return s != null ? s : "";
    }

    private String truncate(String s, int maxLen) {
        if (s == null || s.length() <= maxLen) {
            return s;
        }
        return s.substring(0, maxLen);
    }
}
