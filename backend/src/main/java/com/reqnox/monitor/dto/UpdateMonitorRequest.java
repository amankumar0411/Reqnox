package com.reqnox.monitor.dto;

import com.reqnox.monitor.entity.MonitorInterval;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

@Schema(description = "Partial monitor update payload")
public record UpdateMonitorRequest(
    UUID environmentId,

    @Size(min = 2, max = 150)
    String name,

    HttpMethodType method,

    @Size(max = 2048)
    String url,

    @Valid
    List<KeyValueDto> headers,

    BodyType bodyType,
    String rawBody,
    AuthType authType,
    RequestAuthConfigDto authConfig,

    MonitorInterval interval,

    @Min(500)
    @Max(30000)
    Integer timeoutMs,

    Boolean followRedirects,

    @Min(100)
    @Max(599)
    Integer expectedStatusCode,

    @Min(1)
    @Max(30000)
    Integer maxResponseTimeMs,

    @Min(1)
    @Max(20)
    Integer failureThreshold,

    @Min(1)
    @Max(20)
    Integer recoveryThreshold,

    Boolean notifyOnDown,
    Boolean notifyOnRecovery,
    Boolean notifyOnSlowResponse,
    Boolean checkSslExpiry,

    @Min(1)
    @Max(90)
    Integer sslExpiryWarningDays
) {
}
