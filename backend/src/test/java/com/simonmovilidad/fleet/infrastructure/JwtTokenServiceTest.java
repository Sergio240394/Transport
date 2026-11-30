package com.simonmovilidad.fleet.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.User;
import com.simonmovilidad.fleet.infrastructure.security.JwtTokenService;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class JwtTokenServiceTest {

    private static final String SECRET = "unit-test-secret-with-more-than-32-bytes!!";
    private static final User ADMIN = new User("admin", "Admin", "hash", Role.ADMIN);
    private static final Instant NOW = Instant.parse("2025-06-01T12:00:00Z");
    private static final ObjectMapper JSON = new ObjectMapper();

    private static JwtTokenService service(String secret, Instant now) {
        return new JwtTokenService(secret, "test", Duration.ofMinutes(15), Duration.ofDays(7),
                Clock.fixed(now, ZoneOffset.UTC), JSON);
    }

    private static String b64(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void roundTripsAccessToken() {
        JwtTokenService jwt = service(SECRET, NOW);
        AuthPrincipal p = jwt.verifyAccessToken(jwt.issueAccessToken(ADMIN));
        assertEquals("admin", p.username());
        assertEquals(Role.ADMIN, p.role());
    }

    @Test
    void tokenHasThreeBase64UrlParts() {
        String token = service(SECRET, NOW).issueAccessToken(ADMIN);
        assertEquals(3, token.split("\\.").length);
    }

    @Test
    void rejectsTamperedPayload() {
        JwtTokenService jwt = service(SECRET, NOW);
        String[] parts = jwt.issueAccessToken(new User("operator", "Op", "h", Role.USER)).split("\\.");
        String forged = b64("{\"iss\":\"test\",\"sub\":\"operator\",\"role\":\"ADMIN\",\"typ\":\"access\",\"exp\":9999999999}");
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken(parts[0] + "." + forged + "." + parts[2]));
    }

    @Test
    void rejectsTokenSignedWithAnotherSecret() {
        String token = service("another-secret-another-secret-another-secret", NOW).issueAccessToken(ADMIN);
        assertThrows(UnauthorizedException.class, () -> service(SECRET, NOW).verifyAccessToken(token));
    }

    @Test
    void rejectsExpiredToken() {
        String token = service(SECRET, NOW).issueAccessToken(ADMIN);
        JwtTokenService later = service(SECRET, NOW.plus(Duration.ofMinutes(16)));
        assertThrows(UnauthorizedException.class, () -> later.verifyAccessToken(token));
    }

    @Test
    void acceptsTokenJustBeforeExpiry() {
        String token = service(SECRET, NOW).issueAccessToken(ADMIN);
        service(SECRET, NOW.plus(Duration.ofMinutes(14))).verifyAccessToken(token);
    }

    @Test
    void rejectsAlgNoneToken() {
        String none = b64("{\"alg\":\"none\",\"typ\":\"JWT\"}") + "."
                + b64("{\"iss\":\"test\",\"sub\":\"admin\",\"role\":\"ADMIN\",\"typ\":\"access\",\"exp\":9999999999}") + ".";
        assertThrows(UnauthorizedException.class, () -> service(SECRET, NOW).verifyAccessToken(none));
    }

    @Test
    void refreshTokenCannotBeUsedAsAccessToken() {
        JwtTokenService jwt = service(SECRET, NOW);
        String refresh = jwt.issueRefreshToken(ADMIN);
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken(refresh));
        assertEquals("admin", jwt.verifyRefreshToken(refresh));
    }

    @Test
    void accessTokenCannotBeUsedAsRefreshToken() {
        JwtTokenService jwt = service(SECRET, NOW);
        assertThrows(UnauthorizedException.class, () -> jwt.verifyRefreshToken(jwt.issueAccessToken(ADMIN)));
    }

    @Test
    void rejectsGarbage() {
        JwtTokenService jwt = service(SECRET, NOW);
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken(null));
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken(""));
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken("a.b"));
        assertThrows(UnauthorizedException.class, () -> jwt.verifyAccessToken("a.b.c"));
    }

    @Test
    void shortSecretIsRefused() {
        assertThrows(IllegalArgumentException.class, () -> service("short", NOW));
    }
}
