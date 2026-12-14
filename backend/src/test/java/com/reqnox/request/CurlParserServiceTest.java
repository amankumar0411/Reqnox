package com.reqnox.request;

import com.reqnox.exception.BadRequestException;
import com.reqnox.request.dto.SaveApiRequestDto;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import com.reqnox.request.service.CurlParserService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CurlParserServiceTest {

    private final CurlParserService parser = new CurlParserService();

    @Test
    void shouldParseComplexMultilinePostCurlWithHeadersBasicAuthAndQueryParams() {
        String curl = """
            curl -X POST 'https://api.example.com/v1/orders?dryRun=true&region=us' \\
              -H 'Content-Type: application/json' \\
              -H 'X-Custom: abc' \\
              -u 'alice:s3cr3t' \\
              -d '{"item":"book","qty":2}' \\
              --max-time 15
            """;

        SaveApiRequestDto dto = parser.parse(curl, null, null, null, "Create Order");

        assertThat(dto.name()).isEqualTo("Create Order");
        assertThat(dto.method()).isEqualTo(HttpMethodType.POST);
        assertThat(dto.url()).isEqualTo("https://api.example.com/v1/orders");
        assertThat(dto.bodyType()).isEqualTo(BodyType.JSON);
        assertThat(dto.rawBody()).isEqualTo("{\"item\":\"book\",\"qty\":2}");
        assertThat(dto.authType()).isEqualTo(AuthType.BASIC);
        assertThat(dto.authConfig().username()).isEqualTo("alice");
        assertThat(dto.authConfig().password()).isEqualTo("s3cr3t");
        assertThat(dto.timeoutMs()).isEqualTo(15000);
        assertThat(dto.headers()).hasSize(2);
        assertThat(dto.parameters()).hasSize(2);
    }

    @Test
    void shouldRejectNonCurlOrUnterminatedQuotes() {
        assertThatThrownBy(() -> parser.parse("wget https://example.com", null, null, null, null))
            .isInstanceOf(BadRequestException.class);

        assertThatThrownBy(() -> parser.parse("curl 'https://example.com", null, null, null, null))
            .isInstanceOf(BadRequestException.class);
    }
}
