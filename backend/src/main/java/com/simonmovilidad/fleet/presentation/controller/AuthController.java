package com.simonmovilidad.fleet.presentation.controller;

import com.simonmovilidad.fleet.application.usecase.AuthUseCase;
import com.simonmovilidad.fleet.application.view.Views.AuthResult;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.presentation.dto.Requests.LoginRequest;
import com.simonmovilidad.fleet.presentation.dto.Requests.RefreshRequest;
import com.simonmovilidad.fleet.presentation.security.RequireRoles;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthUseCase auth;

    public AuthController(AuthUseCase auth) {
        this.auth = auth;
    }

    @PostMapping("/login")
    public AuthResult login(@RequestBody LoginRequest body) {
        return auth.login(body.username(), body.password());
    }

    @PostMapping("/refresh")
    public AuthResult refresh(@RequestBody RefreshRequest body) {
        return auth.refresh(body.refreshToken());
    }

    @RequireRoles
    @GetMapping("/me")
    public Map<String, Object> me(AuthPrincipal principal) {
        return Map.of("username", principal.username(), "displayName", principal.displayName(), "role", principal.role());
    }
}
