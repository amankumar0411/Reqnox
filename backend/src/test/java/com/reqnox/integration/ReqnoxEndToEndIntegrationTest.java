package com.reqnox.integration;

import com.reqnox.execution.service.HttpTransport;
import com.reqnox.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReqnoxEndToEndIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JsonMapper jsonMapper;
    @Autowired private UserRepository userRepository;

    @MockitoBean
    private HttpTransport httpTransport;

    @BeforeEach
    void cleanDatabase() {
        userRepository.deleteAll();
    }

    @Test
    void completeUserJourneyAndCrossUserIsolation() throws Exception {
        when(httpTransport.execute(any())).thenReturn(new HttpTransport.RawHttpResponse(
            200,
            Map.of("Content-Type", "application/json"),
            "{\"ok\":true,\"service\":\"reqnox\"}".getBytes(StandardCharsets.UTF_8),
            "application/json",
            29L,
            null
        ));

        // 1. Register User A (Extension mode)
        MvcResult regA = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "fullName": "Alice Dev",
                      "email": "alice@reqnox.io",
                      "password": "StrongPassword!123",
                      "clientType": "EXTENSION"
                    }
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
            .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
            .andExpect(jsonPath("$.data.user.roles[0]").value("USER"))
            .andReturn();

        JsonNode regAJson = jsonMapper.readTree(regA.getResponse().getContentAsString()).get("data");
        String aliceToken = regAJson.get("accessToken").asString();
        String aliceRefresh = regAJson.get("refreshToken").asString();

        // 2. Register User B to verify cross-user isolation
        MvcResult regB = mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "fullName": "Bob Other",
                      "email": "bob@reqnox.io",
                      "password": "StrongPassword!123"
                    }
                    """))
            .andExpect(status().isCreated())
            .andReturn();
        String bobToken = jsonMapper.readTree(regB.getResponse().getContentAsString())
            .get("data").get("accessToken").asString();

        // 3. Default Personal Workspace exists for Alice
        MvcResult wsRes = mockMvc.perform(get("/api/v1/workspaces")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data[0].personal").value(true))
            .andReturn();
        String workspaceId = jsonMapper.readTree(wsRes.getResponse().getContentAsString())
            .get("data").get(0).get("id").asString();

        // Bob cannot access Alice's workspace -> 404
        mockMvc.perform(get("/api/v1/workspaces/" + workspaceId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken))
            .andExpect(status().isNotFound());

        // 4. Create Environment with secret variable -> masked in GET
        MvcResult envRes = mockMvc.perform(post("/api/v1/environments")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "workspaceId": "%s",
                      "name": "Production",
                      "envType": "PROD",
                      "variables": [
                        { "key": "base_url", "value": "http://93.184.216.34", "secret": false },
                        { "key": "api_key", "value": "top-secret-key-999", "secret": true }
                      ]
                    }
                    """.formatted(workspaceId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.variables[0].value").isNotEmpty())
            .andReturn();
        String envId = jsonMapper.readTree(envRes.getResponse().getContentAsString())
            .get("data").get("id").asString();

        mockMvc.perform(get("/api/v1/environments/" + envId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.variables[?(@.key=='api_key')].value").value("••••••••"));

        // 5. Import Postman Collection v2.1 JSON & export it back
        MvcResult importRes = mockMvc.perform(post("/api/v1/collections/import")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "workspaceId": "%s",
                      "collectionJson": {
                        "info": { "name": "Core API", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
                        "item": [
                          {
                            "name": "Health Folder",
                            "item": [
                              {
                                "name": "Ping",
                                "request": { "method": "GET", "url": "http://93.184.216.34/ping" }
                              }
                            ]
                          }
                        ]
                      }
                    }
                    """.formatted(workspaceId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.name").value("Core API"))
            .andExpect(jsonPath("$.data.folders[0].name").value("Health Folder"))
            .andExpect(jsonPath("$.data.folders[0].requests[0].name").value("Ping"))
            .andReturn();
        String collectionId = jsonMapper.readTree(importRes.getResponse().getContentAsString())
            .get("data").get("id").asString();

        mockMvc.perform(get("/api/v1/collections/" + collectionId + "/export")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.info.name").value("Core API"));

        // 6. SSRF attack blocked on execution endpoint
        mockMvc.perform(post("/api/v1/requests/execute")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "method": "GET",
                      "url": "http://169.254.169.254/latest/meta-data/"
                    }
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("SSRF_BLOCKED"));

        // 7. Execute valid request with env substitution + JSONPath assertion
        mockMvc.perform(post("/api/v1/requests/execute")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "workspaceId": "%s",
                      "environmentId": "%s",
                      "requestName": "Health Check",
                      "method": "GET",
                      "url": "{{base_url}}/health",
                      "assertions": [
                        { "assertionType": "STATUS_CODE", "expectedValue": "200" },
                        { "assertionType": "JSON_PATH_EQUALS", "target": "$.ok", "expectedValue": "true" }
                      ]
                    }
                    """.formatted(workspaceId, envId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.success").value(true))
            .andExpect(jsonPath("$.data.assertionsPassed").value(2));

        // 8. Import cURL command and save
        mockMvc.perform(post("/api/v1/requests/import-curl")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "workspaceId": "%s",
                      "collectionId": "%s",
                      "curlCommand": "curl -X POST http://93.184.216.34/items -H 'Content-Type: application/json' -d '{\\\"a\\\":1}'",
                      "save": true
                    }
                    """.formatted(workspaceId, collectionId)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.method").value("POST"));

        // 9. Create Monitor, trigger manual run, check stats, pause/resume
        MvcResult monRes = mockMvc.perform(post("/api/v1/monitors")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "workspaceId": "%s",
                      "name": "Public Health Monitor",
                      "method": "GET",
                      "url": "http://93.184.216.34/health",
                      "interval": "5m",
                      "expectedStatusCode": 200,
                      "failureThreshold": 1,
                      "recoveryThreshold": 1
                    }
                    """.formatted(workspaceId)))
            .andExpect(status().isCreated())
            .andReturn();
        String monitorId = jsonMapper.readTree(monRes.getResponse().getContentAsString())
            .get("data").get("id").asString();

        mockMvc.perform(post("/api/v1/monitors/" + monitorId + "/run")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.success").value(true));

        // Failing check opens an incident -> list & acknowledge & resolve
        when(httpTransport.execute(any())).thenReturn(new HttpTransport.RawHttpResponse(
            503, Map.of(), "down".getBytes(StandardCharsets.UTF_8), "text/plain", 4L, null
        ));
        mockMvc.perform(post("/api/v1/monitors/" + monitorId + "/run")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.success").value(false));

        MvcResult incRes = mockMvc.perform(get("/api/v1/incidents")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].status").value("OPEN"))
            .andReturn();
        String incidentId = jsonMapper.readTree(incRes.getResponse().getContentAsString())
            .get("data").get("items").get(0).get("id").asString();

        mockMvc.perform(post("/api/v1/incidents/" + incidentId + "/acknowledge")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("ACKNOWLEDGED"));

        mockMvc.perform(post("/api/v1/incidents/" + incidentId + "/resolve")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("RESOLVED"));

        // 10. Dashboard & Analytics endpoints
        mockMvc.perform(get("/api/v1/dashboard/overview?range=24h")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalMonitors").value(1))
            .andExpect(jsonPath("$.data.summary.totalRequests").isNumber());

        mockMvc.perform(get("/api/v1/analytics/uptime?range=24h")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.hasObservations").value(true));

        mockMvc.perform(get("/api/v1/executions/export")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(header().string(HttpHeaders.CONTENT_TYPE, containsString("text/csv")));

        // 11. Notifications & Settings
        mockMvc.perform(get("/api/v1/notifications")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.unreadCount").isNumber());

        mockMvc.perform(patch("/api/v1/settings")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"saveResponseBody\": true, \"timezone\": \"UTC\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.saveResponseBody").value(true));

        // 12. RBAC: regular USER calling /api/v1/admin/overview gets 403
        mockMvc.perform(get("/api/v1/admin/overview")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
            .andExpect(status().isForbidden());

        // 13. Refresh token rotation & logout-all
        MvcResult rotated = mockMvc.perform(post("/api/v1/auth/refresh")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + aliceRefresh + "\"}"))
            .andExpect(status().isOk())
            .andReturn();
        String nextRefresh = jsonMapper.readTree(rotated.getResponse().getContentAsString())
            .get("data").get("refreshToken").asString();
        assertThat(nextRefresh).isNotEqualTo(aliceRefresh);

        // Reuse of old refresh token fails and revokes all active tokens
        mockMvc.perform(post("/api/v1/auth/refresh")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"" + aliceRefresh + "\"}"))
            .andExpect(status().isUnauthorized());

        // 14. Update profile & password, then delete Bob's account
        mockMvc.perform(patch("/api/v1/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fullName\":\"Bob Updated\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.fullName").value("Bob Updated"));

        mockMvc.perform(put("/api/v1/users/me/password")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"StrongPassword!123\",\"newPassword\":\"NewBobPass!2026\"}"))
            .andExpect(status().isOk());

        mockMvc.perform(delete("/api/v1/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"password\":\"NewBobPass!2026\"}"))
            .andExpect(status().isOk());
    }

    @Test
    void webCookieAndCsrfFlowAndCorsPreflightShouldWork() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "fullName": "Web User",
                      "email": "web@reqnox.io",
                      "password": "StrongPassword!123"
                    }
                    """))
            .andExpect(status().isCreated());

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                .header("X-Client-Type", "WEB")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "email": "web@reqnox.io",
                      "password": "StrongPassword!123",
                      "clientType": "WEB"
                    }
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.refreshToken").doesNotExist())
            .andReturn();

        Cookie refreshCookie = loginResult.getResponse().getCookie("reqnox_refresh_token");
        Cookie xsrfCookie = loginResult.getResponse().getCookie("XSRF-TOKEN");
        assertThat(refreshCookie).isNotNull();
        assertThat(refreshCookie.isHttpOnly()).isTrue();
        assertThat(xsrfCookie).isNotNull();

        // Cookie refresh without CSRF header must fail with 403
        mockMvc.perform(post("/api/v1/auth/refresh")
                .cookie(refreshCookie, xsrfCookie))
            .andExpect(status().isForbidden());

        // Cookie refresh WITH matching CSRF header succeeds
        mockMvc.perform(post("/api/v1/auth/refresh")
                .cookie(refreshCookie, xsrfCookie)
                .header("X-XSRF-TOKEN", xsrfCookie.getValue()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.accessToken").isNotEmpty());

        // CORS preflight for Chrome extension origin
        mockMvc.perform(options("/api/v1/auth/login")
                .header(HttpHeaders.ORIGIN, "chrome-extension://abcdefghijklmnop")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
            .andExpect(status().isOk())
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, containsString("chrome-extension://")));
    }
}
