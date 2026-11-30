package com.simonmovilidad.fleet.domain.port;

public interface PasswordHasher {
    String hash(String rawPassword);

    boolean matches(String rawPassword, String storedHash);
}
