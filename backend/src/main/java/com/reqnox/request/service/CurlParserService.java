package com.reqnox.request.service;

import com.reqnox.exception.BadRequestException;
import com.reqnox.request.dto.KeyValueDto;
import com.reqnox.request.dto.RequestAuthConfigDto;
import com.reqnox.request.dto.SaveApiRequestDto;
import com.reqnox.request.entity.AuthType;
import com.reqnox.request.entity.BodyType;
import com.reqnox.request.entity.HttpMethodType;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Pure-Java cURL argument tokenizer and parser. Never invokes any external shell.
 */
@Service
public class CurlParserService {

    public SaveApiRequestDto parse(
        String curlCommand,
        UUID workspaceId,
        UUID collectionId,
        UUID folderId,
        String customName
    ) {
        if (curlCommand == null || curlCommand.isBlank()) {
            throw new BadRequestException("INVALID_CURL", "cURL command must not be blank");
        }

        List<String> tokens = tokenize(curlCommand);
        if (tokens.isEmpty() || !"curl".equalsIgnoreCase(tokens.get(0))) {
            throw new BadRequestException("INVALID_CURL", "Command must start with 'curl'");
        }

        HttpMethodType method = null;
        String url = null;
        List<KeyValueDto> headers = new ArrayList<>();
        String rawBody = null;
        BodyType bodyType = BodyType.NONE;
        AuthType authType = AuthType.NONE;
        RequestAuthConfigDto authConfig = null;
        boolean followRedirects = true;
        int timeoutMs = 10000;

        for (int i = 1; i < tokens.size(); i++) {
            String token = tokens.get(i);
            switch (token) {
                case "-X", "--request" -> {
                    String methodStr = nextArg(tokens, ++i, token);
                    method = parseMethod(methodStr);
                }
                case "-H", "--header" -> {
                    String headerLine = nextArg(tokens, ++i, token);
                    int colonIdx = headerLine.indexOf(':');
                    if (colonIdx > 0) {
                        String key = headerLine.substring(0, colonIdx).trim();
                        String value = headerLine.substring(colonIdx + 1).trim();
                        headers.add(new KeyValueDto(key, value, true));
                    }
                }
                case "-d", "--data", "--data-raw", "--data-binary", "--data-ascii" -> {
                    rawBody = nextArg(tokens, ++i, token);
                    if (bodyType == BodyType.NONE) {
                        bodyType = inferBodyType(rawBody, headers);
                    }
                }
                case "--data-urlencode" -> {
                    String part = nextArg(tokens, ++i, token);
                    rawBody = (rawBody == null || rawBody.isEmpty()) ? part : rawBody + "&" + part;
                    bodyType = BodyType.FORM_URLENCODED;
                }
                case "-u", "--user" -> {
                    String creds = nextArg(tokens, ++i, token);
                    int sep = creds.indexOf(':');
                    String username = sep >= 0 ? creds.substring(0, sep) : creds;
                    String password = sep >= 0 ? creds.substring(sep + 1) : "";
                    authType = AuthType.BASIC;
                    authConfig = new RequestAuthConfigDto(username, password, null, null, null, null, null, null);
                }
                case "-A", "--user-agent" -> {
                    String ua = nextArg(tokens, ++i, token);
                    headers.add(new KeyValueDto("User-Agent", ua, true));
                }
                case "-L", "--location" -> followRedirects = true;
                case "--max-time", "-m" -> {
                    String secondsStr = nextArg(tokens, ++i, token);
                    try {
                        int seconds = Integer.parseInt(secondsStr);
                        timeoutMs = Math.max(500, Math.min(30000, seconds * 1000));
                    } catch (NumberFormatException ignored) {
                        throw new BadRequestException("INVALID_CURL", "Invalid --max-time value: " + secondsStr);
                    }
                }
                case "--url" -> url = nextArg(tokens, ++i, token);
                case "-i", "--include", "-s", "--silent", "-S", "--show-error", "-v", "--verbose", "-k", "--insecure", "--compressed" -> {
                    // Recognized cURL flags without argument
                }
                default -> {
                    if (!token.startsWith("-") && url == null) {
                        url = token;
                    }
                }
            }
        }

        if (url == null || url.isBlank()) {
            throw new BadRequestException("INVALID_CURL", "No target URL found in cURL command");
        }

        if (method == null) {
            method = rawBody != null ? HttpMethodType.POST : HttpMethodType.GET;
        }

        List<KeyValueDto> queryParams = new ArrayList<>();
        String cleanUrl = extractQueryParams(url, queryParams);

        String resolvedName = (customName != null && !customName.isBlank())
            ? customName.trim()
            : method.name() + " " + summarizePath(cleanUrl);

        return new SaveApiRequestDto(
            workspaceId,
            collectionId,
            folderId,
            resolvedName,
            "Imported from cURL",
            method,
            cleanUrl,
            bodyType,
            rawBody,
            authType,
            authConfig,
            timeoutMs,
            followRedirects,
            headers,
            queryParams,
            List.of()
        );
    }

    private List<String> tokenize(String command) {
        String normalized = command.replace("\\\r\n", " ").replace("\\\n", " ").trim();
        List<String> tokens = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean inSingle = false;
        boolean inDouble = false;
        boolean escaping = false;
        boolean hasToken = false;

        for (int i = 0; i < normalized.length(); i++) {
            char c = normalized.charAt(i);
            if (escaping) {
                current.append(c);
                escaping = false;
                hasToken = true;
                continue;
            }
            if (c == '\\' && !inSingle) {
                escaping = true;
                hasToken = true;
                continue;
            }
            if (c == '\'' && !inDouble) {
                inSingle = !inSingle;
                hasToken = true;
                continue;
            }
            if (c == '"' && !inSingle) {
                inDouble = !inDouble;
                hasToken = true;
                continue;
            }
            if (!inSingle && !inDouble && Character.isWhitespace(c)) {
                if (hasToken) {
                    tokens.add(current.toString());
                    current.setLength(0);
                    hasToken = false;
                }
                continue;
            }
            current.append(c);
            hasToken = true;
        }

        if (inSingle || inDouble) {
            throw new BadRequestException("INVALID_CURL", "Unterminated quote in cURL command");
        }
        if (hasToken) {
            tokens.add(current.toString());
        }
        return tokens;
    }

    private String nextArg(List<String> tokens, int idx, String flag) {
        if (idx >= tokens.size()) {
            throw new BadRequestException("INVALID_CURL", "Missing argument after " + flag);
        }
        return tokens.get(idx);
    }

    private HttpMethodType parseMethod(String method) {
        try {
            return HttpMethodType.valueOf(method.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("INVALID_CURL", "Unsupported HTTP method: " + method);
        }
    }

    private BodyType inferBodyType(String body, List<KeyValueDto> headers) {
        for (KeyValueDto h : headers) {
            if ("Content-Type".equalsIgnoreCase(h.key()) && h.value() != null) {
                String ct = h.value().toLowerCase(Locale.ROOT);
                if (ct.contains("json")) return BodyType.JSON;
                if (ct.contains("xml")) return BodyType.XML;
                if (ct.contains("x-www-form-urlencoded")) return BodyType.FORM_URLENCODED;
            }
        }
        String trimmed = body != null ? body.trim() : "";
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            return BodyType.JSON;
        }
        if (trimmed.startsWith("<")) {
            return BodyType.XML;
        }
        return BodyType.TEXT;
    }

    private String extractQueryParams(String rawUrl, List<KeyValueDto> out) {
        int qIdx = rawUrl.indexOf('?');
        if (qIdx < 0) {
            return rawUrl;
        }
        String base = rawUrl.substring(0, qIdx);
        String query = rawUrl.substring(qIdx + 1);
        for (String pair : query.split("&")) {
            if (pair.isEmpty()) continue;
            int eqIdx = pair.indexOf('=');
            String key = eqIdx >= 0 ? decode(pair.substring(0, eqIdx)) : decode(pair);
            String val = eqIdx >= 0 ? decode(pair.substring(eqIdx + 1)) : "";
            out.add(new KeyValueDto(key, val, true));
        }
        return base;
    }

    private String decode(String s) {
        try {
            return URLDecoder.decode(s, StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return s;
        }
    }

    private String summarizePath(String url) {
        try {
            URI uri = URI.create(url);
            String path = uri.getPath();
            return (uri.getHost() != null ? uri.getHost() : "") + (path != null ? path : "");
        } catch (Exception ex) {
            return "Imported Request";
        }
    }
}
