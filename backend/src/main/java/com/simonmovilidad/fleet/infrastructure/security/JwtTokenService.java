package com.simonmovilidad.fleet.infrastructure.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.User;
import com.simonmovilidad.fleet.domain.port.TokenService;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Hand-written JWT (RFC 7519) using HS256 - no JWT/security library is used for signing or validation,
 * only the JDK's {@code javax.crypto.Mac} (HMAC-SHA256) and Base64URL.
 *
 * <p>Validation steps, in order: structure (3 parts) -> header {@code alg} must be exactly HS256 (so
 * {@code alg:none} and algorithm-confusion attacks are rejected) -> constant-time signature compare ->
 * issuer -> expiration -> token type (access vs refresh, so a refresh token can never be used as access).
 * Jackson is used only as a JSON parser for the already-authenticated payload.
 */
public class JwtTokenService implements TokenService {

    private static final Base64.Encoder B64_ENC = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64_DEC = Base64.getUrlDecoder();
    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() { };
    private static final String HMAC = "HmacSHA256";

    private final byte[] secret;
    private final String issuer;
    private final Duration accessTtl;
    private final Duration refreshTtl;
    private final Clock clock;
    private final ObjectMapper json;

    public JwtTokenService(String secret, String issuer, Duration accessTtl, Duration refreshTtl, Clock clock,
                           ObjectMapper json) {
        byte[] key = secret.getBytes(StandardCharsets.UTF_8);
        if (key.length < 32) throw new IllegalArgumentException("JWT secret must be at least 32 bytes");
        this.secret = key;
        this.issuer = issuer;
        this.accessTtl = accessTtl;
        this.refreshTtl = refreshTtl;
        this.clock = clock;
        this.json = json;
    }

    @Override
    public String issueAccessToken(User user) {
        return sign(user, "access", accessTtl);
    }

    @Override
    public String issueRefreshToken(User user) {
        return sign(user, "refresh", refreshTtl);
    }

    @Override
    public long accessTtlSeconds() {
        return accessTtl.toSeconds();
    }

    @Override
    public AuthPrincipal verifyAccessToken(String token) {
        Map<String, Object> claims = verify(token, "access");
        try {
            return new AuthPrincipal((String) claims.get("sub"), (String) claims.getOrDefault("name", ""),
                    Role.valueOf((String) claims.get("role")));
        } catch (RuntimeException e) {
            throw new UnauthorizedException("invalid token claims");
        }
    }

    @Override
    public String verifyRefreshToken(String token) {
        Object sub = verify(token, "refresh").get("sub");
        if (!(sub instanceof String s) || s.isBlank()) throw new UnauthorizedException("invalid token claims");
        return s;
    }

    // ---------------------------------------------------------------- internals

    private String sign(User user, String type, Duration ttl) {
        long now = clock.instant().getEpochSecond();
        Map<String, Object> header = new LinkedHashMap<>();
        header.put("alg", "HS256");
        header.put("typ", "JWT");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("iss", issuer);
        payload.put("sub", user.username());
        payload.put("name", user.displayName());
        payload.put("role", user.role().name());
        payload.put("typ", type);
        payload.put("iat", now);
        payload.put("exp", now + ttl.toSeconds());
        payload.put("jti", UUID.randomUUID().toString());
        String signingInput = b64(toJson(header)) + "." + b64(toJson(payload));
        return signingInput + "." + B64_ENC.encodeToString(hmac(signingInput));
    }

    private Map<String, Object> verify(String token, String expectedType) {
        if (token == null || token.length() > 4096) throw new UnauthorizedException("invalid token");
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3) throw new UnauthorizedException("invalid token");

        Map<String, Object> header = parseJson(parts[0]);
        if (!"HS256".equals(header.get("alg"))) throw new UnauthorizedException("unsupported algorithm");

        byte[] given;
        try {
            given = B64_DEC.decode(parts[2]);
        } catch (IllegalArgumentException e) {
            throw new UnauthorizedException("invalid token");
        }
        byte[] expected = hmac(parts[0] + "." + parts[1]);
        if (!MessageDigest.isEqual(expected, given)) throw new UnauthorizedException("invalid signature");

        Map<String, Object> claims = parseJson(parts[1]);
        if (!issuer.equals(claims.get("iss"))) throw new UnauthorizedException("invalid issuer");
        if (!(claims.get("exp") instanceof Number exp) || clock.instant().getEpochSecond() >= exp.longValue()) {
            throw new UnauthorizedException("token expired");
        }
        if (!expectedType.equals(claims.get("typ"))) throw new UnauthorizedException("wrong token type");
        return claims;
    }

    private byte[] hmac(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC);
            mac.init(new SecretKeySpec(secret, HMAC));
            return mac.doFinal(data.getBytes(StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC unavailable", e);
        }
    }

    private Map<String, Object> parseJson(String b64) {
        try {
            return json.readValue(B64_DEC.decode(b64), MAP);
        } catch (Exception e) {
            throw new UnauthorizedException("invalid token");
        }
    }

    private byte[] toJson(Map<String, Object> map) {
        try {
            return json.writeValueAsBytes(map);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String b64(byte[] bytes) {
        return B64_ENC.encodeToString(bytes);
    }
}
