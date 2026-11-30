package com.simonmovilidad.fleet.infrastructure.config;

import com.simonmovilidad.fleet.domain.port.TokenService;
import com.simonmovilidad.fleet.infrastructure.realtime.FleetWebSocketHandler;
import com.simonmovilidad.fleet.infrastructure.realtime.TokenHandshakeInterceptor;
import com.simonmovilidad.fleet.presentation.security.AuthInterceptor;
import com.simonmovilidad.fleet.presentation.security.PrincipalArgumentResolver;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebConfig implements WebMvcConfigurer, WebSocketConfigurer {

    private final TokenService tokens;
    private final FleetWebSocketHandler socketHandler;
    private final String[] allowedOrigins;

    public WebConfig(TokenService tokens, FleetWebSocketHandler socketHandler,
                     @Value("${fleet.cors.allowed-origins:*}") String[] allowedOrigins) {
        this.tokens = tokens;
        this.socketHandler = socketHandler;
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new AuthInterceptor(tokens)).addPathPatterns("/api/**");
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new PrincipalArgumentResolver());
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**").allowedOriginPatterns(allowedOrigins)
                .allowedMethods("GET", "POST", "OPTIONS").allowedHeaders("*").maxAge(3600);
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(socketHandler, "/ws")
                .addInterceptors(new TokenHandshakeInterceptor(tokens))
                .setAllowedOriginPatterns(allowedOrigins);
    }
}
