package com.simonmovilidad.fleet.infrastructure;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.simonmovilidad.fleet.infrastructure.security.Pbkdf2PasswordHasher;
import org.junit.jupiter.api.Test;

class Pbkdf2PasswordHasherTest {

    private final Pbkdf2PasswordHasher hasher = new Pbkdf2PasswordHasher(1_000);

    @Test
    void verifiesCorrectPassword() {
        assertTrue(hasher.matches("s3cret!", hasher.hash("s3cret!")));
    }

    @Test
    void rejectsWrongPassword() {
        assertFalse(hasher.matches("wrong", hasher.hash("s3cret!")));
    }

    @Test
    void usesRandomSalt() {
        assertNotEquals(hasher.hash("same"), hasher.hash("same"));
    }

    @Test
    void malformedHashNeverMatches() {
        assertFalse(hasher.matches("x", "not-a-hash"));
        assertFalse(hasher.matches("x", "pbkdf2$abc$@@$@@"));
    }
}
