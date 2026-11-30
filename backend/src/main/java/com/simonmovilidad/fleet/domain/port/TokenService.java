package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.User;

public interface TokenService {
    String issueAccessToken(User user);

    String issueRefreshToken(User user);

    long accessTtlSeconds();

    /** Throws UnauthorizedException when the token is invalid or expired. */
    AuthPrincipal verifyAccessToken(String token);

    /** Returns the username. Throws UnauthorizedException when the token is invalid or expired. */
    String verifyRefreshToken(String token);
}
