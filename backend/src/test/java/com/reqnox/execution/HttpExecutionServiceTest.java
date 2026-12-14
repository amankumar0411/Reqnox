package com.reqnox.execution;

import com.reqnox.environment.service.EnvironmentService;
import com.reqnox.exception.SsrfBlockedException;
import com.reqnox.execution.dto.ExecuteRequestDto;
import com.reqnox.execution.dto.ExecutionResponse;
import com.reqnox.execution.entity.Execution;
import com.reqnox.execution.entity.ExecutionType;
import com.reqnox.execution.repository.ExecutionRepository;
import com.reqnox.execution.service.AssertionEvaluator;
import com.reqnox.execution.service.HttpExecutionService;
import com.reqnox.execution.service.HttpTransport;
import com.reqnox.execution.service.SsrfProtectionService;
import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.entity.AssertionType;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.request.service.ApiRequestService;
import com.reqnox.security.RateLimitService;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.json.JsonMapper;

import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HttpExecutionServiceTest {

    @Mock private HttpTransport httpTransport;
    @Mock private EnvironmentService environmentService;
    @Mock private ApiRequestService apiRequestService;
    @Mock private ExecutionRepository executionRepository;
    @Mock private WorkspaceService workspaceService;
    @Mock private UserService userService;
    @Mock private UserSettingsService userSettingsService;

    private SsrfProtectionService ssrfProtectionService;
    private HttpExecutionService executionService;

    @BeforeEach
    void setUp() {
        ssrfProtectionService = new SsrfProtectionService(host -> switch (host) {
            case "api.example.com", "cdn.other-origin.com" ->
                new InetAddress[]{InetAddress.getByAddress(host, new byte[]{93, (byte) 184, (byte) 216, 34})};
            case "internal.local" ->
                new InetAddress[]{InetAddress.getByAddress(host, new byte[]{10, 0, 0, 5})};
            default -> new InetAddress[]{InetAddress.getByAddress(host, new byte[]{93, (byte) 184, (byte) 216, 34})};
        });

        executionService = new HttpExecutionService(
            ssrfProtectionService,
            httpTransport,
            new AssertionEvaluator(),
            environmentService,
            apiRequestService,
            executionRepository,
            workspaceService,
            userService,
            userSettingsService,
            new RateLimitService(),
            JsonMapper.builder().build()
        );
        ReflectionTestUtils.setField(executionService, "maxExecutionsPerMinute", 60);
        ReflectionTestUtils.setField(executionService, "maxConcurrentPerUser", 5);
        ReflectionTestUtils.setField(executionService, "connectTimeoutMs", 5000);
        ReflectionTestUtils.setField(executionService, "defaultReadTimeoutMs", 10000);
        ReflectionTestUtils.setField(executionService, "maxReadTimeoutMs", 30000);
        ReflectionTestUtils.setField(executionService, "maxRequestBodyBytes", 2097152);
        ReflectionTestUtils.setField(executionService, "maxResponseBodyBytes", 5242880);
        ReflectionTestUtils.setField(executionService, "maxRedirects", 5);
        ReflectionTestUtils.setField(executionService, "storeResponseBodyByDefault", false);
        ReflectionTestUtils.setField(executionService, "maxStoredResponseChars", 8192);
    }

    @Test
    void shouldSubstituteEnvVarsInjectBearerAndEvaluateAssertions() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID envId = UUID.randomUUID();
        User owner = User.builder().id(userId).email("u@reqnox.io").build();
        Workspace ws = Workspace.builder().id(UUID.randomUUID()).owner(owner).name("Personal").build();

        when(userService.findEntityById(userId)).thenReturn(owner);
        when(userSettingsService.getSettingsEntity(userId)).thenReturn(null);
        when(environmentService.resolveVariablesMap(envId, userId)).thenReturn(Map.of(
            "base_url", "https://api.example.com",
            "token", "secret-token-123"
        ));
        when(environmentService.substitute(any(), any())).thenAnswer(inv -> {
            String tpl = inv.getArgument(0);
            Map<String, String> vars = inv.getArgument(1);
            if (tpl == null) return null;
            return tpl.replace("{{base_url}}", vars.get("base_url")).replace("{{token}}", vars.get("token"));
        });
        when(executionRepository.save(any(Execution.class))).thenAnswer(inv -> {
            Execution e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        List<HttpTransport.TransportRequest> captured = new ArrayList<>();
        when(httpTransport.execute(any())).thenAnswer(inv -> {
            HttpTransport.TransportRequest req = inv.getArgument(0);
            captured.add(req);
            return new HttpTransport.RawHttpResponse(
                200,
                Map.of("Content-Type", "application/json", "X-Trace", "abc"),
                "{\"status\":\"ok\",\"data\":{\"id\":42}}".getBytes(StandardCharsets.UTF_8),
                "application/json",
                31L,
                null
            );
        });

        ExecuteRequestDto dto = new ExecuteRequestDto(
            ws.getId(), envId, "Get Status", HttpMethodType.GET, "{{base_url}}/v1/status",
            BodyType.NONE, null, null, AuthType.BEARER,
            new RequestAuthConfigDto(null, null, "{{token}}", null, null, null, null, null),
            5000, true, false, List.of(), List.of(),
            List.of(
                new AssertionDto(AssertionType.STATUS_CODE, null, "200", true),
                new AssertionDto(AssertionType.HEADER_EXISTS, "x-trace", null, true),
                new AssertionDto(AssertionType.JSON_PATH_EQUALS, "$.data.id", "42", true),
                new AssertionDto(AssertionType.BODY_CONTAINS, null, "\"ok\"", true)
            )
        );

        ExecutionResponse response = executionService.executeInternal(userId, ws, null, null, ExecutionType.MANUAL, dto);

        assertThat(response.success()).isTrue();
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.assertionsPassed()).isEqualTo(4);
        assertThat(response.assertionsFailed()).isZero();
        assertThat(captured).hasSize(1);
        assertThat(captured.get(0).headers().get("Authorization")).isEqualTo("Bearer secret-token-123");
    }

    @Test
    void shouldStripCredentialsOnCrossOriginRedirectAndBlockInternalRedirect() throws Exception {
        UUID userId = UUID.randomUUID();
        User owner = User.builder().id(userId).email("u@reqnox.io").build();
        Workspace ws = Workspace.builder().id(UUID.randomUUID()).owner(owner).name("Personal").build();

        when(userService.findEntityById(userId)).thenReturn(owner);
        when(userSettingsService.getSettingsEntity(userId)).thenReturn(null);
        when(environmentService.resolveVariablesMap(null, userId)).thenReturn(Map.of());
        when(environmentService.substitute(any(), any())).thenAnswer(inv -> inv.getArgument(0));
        when(executionRepository.save(any(Execution.class))).thenAnswer(inv -> {
            Execution e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        List<HttpTransport.TransportRequest> requests = new ArrayList<>();
        when(httpTransport.execute(any())).thenAnswer(inv -> {
            HttpTransport.TransportRequest req = inv.getArgument(0);
            requests.add(req);
            if (requests.size() == 1) {
                return new HttpTransport.RawHttpResponse(
                    302,
                    Map.of("Location", "https://cdn.other-origin.com/public"),
                    new byte[0],
                    null,
                    0L,
                    null
                );
            }
            return new HttpTransport.RawHttpResponse(
                200,
                Map.of("Content-Type", "text/plain"),
                "ok".getBytes(StandardCharsets.UTF_8),
                "text/plain",
                2L,
                null
            );
        });

        ExecuteRequestDto dto = new ExecuteRequestDto(
            ws.getId(), null, "Redirect Test", HttpMethodType.GET, "https://api.example.com/start",
            BodyType.NONE, null, null, AuthType.BEARER,
            new RequestAuthConfigDto(null, null, "top-secret", null, null, null, null, null),
            5000, true, false, List.of(), List.of(), List.of()
        );

        ExecutionResponse resp = executionService.executeInternal(userId, ws, null, null, ExecutionType.MANUAL, dto);
        assertThat(resp.statusCode()).isEqualTo(200);
        assertThat(requests).hasSize(2);
        assertThat(requests.get(0).headers()).containsKey("Authorization");
        assertThat(requests.get(1).headers()).doesNotContainKey("Authorization");

        // Now test redirect targeting internal.local (10.0.0.5) -> must be blocked by SSRF guard!
        when(httpTransport.execute(any())).thenReturn(new HttpTransport.RawHttpResponse(
            302, Map.of("Location", "http://internal.local/secret"), new byte[0], null, 0L, null
        ));

        assertThatThrownBy(() -> executionService.executeInternal(userId, ws, null, null, ExecutionType.MANUAL, dto))
            .isInstanceOf(SsrfBlockedException.class);
    }
}
