package com.simonmovilidad.fleet.application.usecase;

import com.simonmovilidad.fleet.application.view.Views.AuthResult;
import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import com.simonmovilidad.fleet.domain.model.User;
import com.simonmovilidad.fleet.domain.port.PasswordHasher;
import com.simonmovilidad.fleet.domain.port.TokenService;
import com.simonmovilidad.fleet.domain.port.UserRepository;

/** Login (credentials -> access+refresh tokens) and refresh (refresh token -> new pair). */
public class AuthUseCase {

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final TokenService tokens;
    /** Verified against when the user does not exist, so response time does not reveal valid usernames. */
    private final String dummyHash;

    public AuthUseCase(UserRepository users, PasswordHasher hasher, TokenService tokens) {
        this.users = users;
        this.hasher = hasher;
        this.tokens = tokens;
        this.dummyHash = hasher.hash("timing-equalizer");
    }

    public AuthResult login(String username, String password) {
        if (username == null || password == null || username.isBlank() || password.isEmpty()) {
            throw new UnauthorizedException("invalid credentials");
        }
        User user = users.findByUsername(username.trim().toLowerCase()).orElse(null);
        boolean ok = hasher.matches(password, user != null ? user.passwordHash() : dummyHash);
        if (user == null || !ok) throw new UnauthorizedException("invalid credentials");
        return issue(user);
    }

    public AuthResult refresh(String refreshToken) {
        String username = tokens.verifyRefreshToken(refreshToken);
        User user = users.findByUsername(username).orElseThrow(() -> new UnauthorizedException("user no longer exists"));
        return issue(user);
    }

    private AuthResult issue(User user) {
        return new AuthResult(tokens.issueAccessToken(user), tokens.issueRefreshToken(user), tokens.accessTtlSeconds(),
                user.username(), user.displayName(), user.role());
    }
}
