package com.reqnox.security;

import com.reqnox.exception.RateLimitExceededException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;

/**
 * Enforces sliding-window per-IP rate limits on authentication endpoints.
 */
@Component
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private final RateLimitService rateLimitService;
    private final HandlerExceptionResolver resolver;
    private final int maxRequestsPerMinute;

    public AuthRateLimitFilter(
        RateLimitService rateLimitService,
        @Qualifier("handlerExceptionResolver") HandlerExceptionResolver resolver,
        @Value("${reqnox.rate-limit.auth.requests-per-minute:30}") int maxRequestsPerMinute
    ) {
        this.rateLimitService = rateLimitService;
        this.resolver = resolver;
        this.maxRequestsPerMinute = maxRequestsPerMinute;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path == null || !path.startsWith("/api/v1/auth/");
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        String clientIp = resolveClientIp(request);
        try {
            rateLimitService.checkRateLimit("auth:" + clientIp, maxRequestsPerMinute);
            filterChain.doFilter(request, response);
        } catch (RateLimitExceededException ex) {
            resolver.resolveException(request, response, null, ex);
        }
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
