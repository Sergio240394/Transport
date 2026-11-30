package com.simonmovilidad.fleet.domain;

import static org.junit.jupiter.api.Assertions.assertThrows;

import com.simonmovilidad.fleet.domain.exception.ValidationException;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class TelemetryReadingTest {

    private static final Instant T = Instant.parse("2025-01-01T00:00:00Z");

    @Test
    void acceptsValidReading() {
        new TelemetryReading("DEV-A1B2-XC54", T, 4.6, -74.0, 40, 55.5, 90);
    }

    @Test
    void rejectsOutOfRangeValues() {
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, 91, 0, 0, 50, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, 0, 181, 0, 50, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, 0, 0, -1, 50, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, 0, 0, 0, 101, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, 0, 0, 0, 50, 500));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV-A1B2-XC54", T, Double.NaN, 0, 0, 50, 90));
    }

    @Test
    void rejectsBadDeviceId() {
        assertThrows(ValidationException.class, () -> new TelemetryReading("x", T, 0, 0, 0, 50, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading("DEV;DROP TABLE", T, 0, 0, 0, 50, 90));
        assertThrows(ValidationException.class, () -> new TelemetryReading(null, T, 0, 0, 0, 50, 90));
    }
}
