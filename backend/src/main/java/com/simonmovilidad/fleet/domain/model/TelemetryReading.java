package com.simonmovilidad.fleet.domain.model;

import com.simonmovilidad.fleet.domain.exception.ValidationException;
import java.time.Instant;

/** One immutable sensor sample. Invariants are enforced at construction. */
public record TelemetryReading(
        String deviceId,
        Instant timestamp,
        double latitude,
        double longitude,
        double speedKmh,
        double fuelPercent,
        double temperatureC) {

    public TelemetryReading {
        if (deviceId == null || !deviceId.matches("^[A-Za-z0-9-]{4,32}$")) {
            throw new ValidationException("deviceId must be 4-32 chars of letters, digits or '-'");
        }
        if (timestamp == null) throw new ValidationException("timestamp is required");
        range("latitude", latitude, -90, 90);
        range("longitude", longitude, -180, 180);
        range("speedKmh", speedKmh, 0, 300);
        range("fuelPercent", fuelPercent, 0, 100);
        range("temperatureC", temperatureC, -60, 200);
    }

    private static void range(String field, double v, double min, double max) {
        if (Double.isNaN(v) || v < min || v > max) {
            throw new ValidationException(field + " must be between " + min + " and " + max);
        }
    }
}
