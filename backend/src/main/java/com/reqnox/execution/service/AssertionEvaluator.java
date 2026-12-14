package com.reqnox.execution.service;

import com.jayway.jsonpath.JsonPath;
import com.reqnox.execution.dto.AssertionResultDto;
import com.reqnox.request.dto.AssertionDto;
import com.reqnox.request.entity.AssertionType;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Evaluates declarative HTTP response assertions without executing arbitrary code.
 */
@Service
public class AssertionEvaluator {

    public List<AssertionResultDto> evaluate(
        List<AssertionDto> assertions,
        int statusCode,
        long responseTimeMs,
        Map<String, String> headers,
        String body
    ) {
        if (assertions == null || assertions.isEmpty()) {
            return List.of();
        }
        List<AssertionResultDto> results = new ArrayList<>();
        for (AssertionDto assertion : assertions) {
            if (Boolean.FALSE.equals(assertion.enabled())) {
                continue;
            }
            results.add(evaluateSingle(assertion, statusCode, responseTimeMs, headers, body));
        }
        return results;
    }

    private AssertionResultDto evaluateSingle(
        AssertionDto assertion,
        int statusCode,
        long responseTimeMs,
        Map<String, String> headers,
        String body
    ) {
        AssertionType type = assertion.assertionType();
        String target = assertion.target();
        String expected = assertion.expectedValue();

        return switch (type) {
            case STATUS_CODE -> {
                String actual = String.valueOf(statusCode);
                boolean passed = Objects.equals(expected != null ? expected.trim() : "", actual);
                yield new AssertionResultDto(type, target, expected, actual, passed,
                    passed ? "Status code matched " + actual : "Expected status " + expected + " but got " + actual);
            }
            case RESPONSE_TIME_MAX_MS -> {
                long maxMs;
                try {
                    maxMs = Long.parseLong(expected != null ? expected.trim() : "0");
                } catch (NumberFormatException ex) {
                    yield new AssertionResultDto(type, target, expected, String.valueOf(responseTimeMs), false,
                        "Invalid numeric threshold: " + expected);
                }
                boolean passed = responseTimeMs <= maxMs;
                yield new AssertionResultDto(type, target, expected, String.valueOf(responseTimeMs), passed,
                    passed ? "Response time " + responseTimeMs + "ms <= " + maxMs + "ms"
                        : "Response time " + responseTimeMs + "ms exceeded " + maxMs + "ms");
            }
            case HEADER_EXISTS -> {
                String headerVal = findHeaderIgnoreCase(headers, target);
                boolean passed = headerVal != null;
                yield new AssertionResultDto(type, target, expected, headerVal, passed,
                    passed ? "Header '" + target + "' present" : "Header '" + target + "' missing");
            }
            case HEADER_EQUALS -> {
                String headerVal = findHeaderIgnoreCase(headers, target);
                boolean passed = headerVal != null && Objects.equals(headerVal, expected);
                yield new AssertionResultDto(type, target, expected, headerVal, passed,
                    passed ? "Header '" + target + "' matched" : "Header '" + target + "' was '" + headerVal + "'");
            }
            case JSON_PATH_EQUALS -> evaluateJsonPath(type, target, expected, body);
            case BODY_CONTAINS -> {
                String safeBody = body != null ? body : "";
                boolean passed = expected != null && safeBody.contains(expected);
                yield new AssertionResultDto(type, target, expected, passed ? "[MATCHED]" : "[NOT_FOUND]", passed,
                    passed ? "Response body contains expected text" : "Response body missing expected text");
            }
        };
    }

    private AssertionResultDto evaluateJsonPath(AssertionType type, String jsonPath, String expected, String body) {
        if (body == null || body.isBlank()) {
            return new AssertionResultDto(type, jsonPath, expected, null, false, "Response body is empty");
        }
        if (jsonPath == null || jsonPath.isBlank()) {
            return new AssertionResultDto(type, jsonPath, expected, null, false, "JSONPath expression is required");
        }
        try {
            Object extracted = JsonPath.read(body, jsonPath);
            String actual = extracted != null ? String.valueOf(extracted) : "null";
            boolean passed = Objects.equals(actual, expected);
            return new AssertionResultDto(type, jsonPath, expected, actual, passed,
                passed ? "JSONPath '" + jsonPath + "' matched" : "Expected '" + expected + "' but got '" + actual + "'");
        } catch (Exception ex) {
            return new AssertionResultDto(type, jsonPath, expected, null, false,
                "JSONPath evaluation failed: " + ex.getMessage());
        }
    }

    private String findHeaderIgnoreCase(Map<String, String> headers, String target) {
        if (headers == null || target == null) {
            return null;
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey().equalsIgnoreCase(target.trim())) {
                return entry.getValue();
            }
        }
        return null;
    }
}
