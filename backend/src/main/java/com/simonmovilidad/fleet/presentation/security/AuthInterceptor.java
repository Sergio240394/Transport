package com.simonmovilidad.fleet.presentation.security;

import com.simonmovilidad.fleet.domain.exception.ForbiddenException;
import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.port.TokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Arrays;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Authentication + role authorization for REST endpoints, driven by {@link RequireRoles}.
 * Verifies the Bearer token with our own {@code TokenService} and exposes the principal to controllers.
 */
public class AuthInterceptor implements HandlerInterceptor {

    public static final String PRINCIPAL_ATTR = "fleet.principal";

    private final TokenService tokens;

    public AuthInterceptor(TokenService tokens) {
        this.tokens = tokens;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod method)) return true;

        RequireRoles rule = AnnotatedElementUtils.findMergedAnnotation(method.getMethod(), RequireRoles.class);
        if (rule == null) rule = AnnotatedElementUtils.findMergedAnnotation(method.getBeanType(), RequireRoles.class);
        if (rule == null) return true; // public endpoint

        String header = request.getHeader("Authorization");
        if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw new UnauthorizedException("missing bearer token");
        }
        AuthPrincipal principal = tokens.verifyAccessToken(header.substring(7).trim());
        if (rule.value().length > 0 && !Arrays.asList(rule.value()).contains(principal.role())) {
            throw new ForbiddenException("role " + principal.role() + " is not allowed here");
        }
        request.setAttribute(PRINCIPAL_ATTR, principal);
        return true;
    }
}
