package com.simonmovilidad.fleet.infrastructure.realtime;

import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.port.TokenService;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

/** Browsers cannot set headers on a WebSocket upgrade, so the access token travels as ?token=. */
public class TokenHandshakeInterceptor implements HandshakeInterceptor {

    private final TokenService tokens;

    public TokenHandshakeInterceptor(TokenService tokens) {
        this.tokens = tokens;
    }

    @Override
    public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                                   Map<String, Object> attributes) {
        String token = UriComponentsBuilder.fromUri(request.getURI()).build().getQueryParams().getFirst("token");
        try {
            AuthPrincipal principal = tokens.verifyAccessToken(token);
            attributes.put(FleetWebSocketHandler.PRINCIPAL_ATTR, principal);
            return true;
        } catch (UnauthorizedException e) {
            response.setStatusCode(HttpStatus.UNAUTHORIZED);
            return false;
        }
    }

    @Override
    public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler,
                               Exception exception) {
        // nothing to do
    }
}
