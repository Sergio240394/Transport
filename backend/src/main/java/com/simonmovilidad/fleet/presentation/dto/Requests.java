package com.simonmovilidad.fleet.presentation.dto;

import com.simonmovilidad.fleet.domain.exception.ValidationException;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeParseException;

public final class Requests {

    private Requests() {
    }

    public record LoginRequest(String username, String password) {
    }

    public record RefreshRequest(String refreshToken) {
    }

    public record PushTokenRequest(String token) {
    }

    /** Wire format of one sensor sample. Boxed types so a missing field is a 400, not a silent 0. */
    public record TelemetryRequest(
            String deviceId,
            String timestamp,
            Double latitude,
            Double longitude,
            Double speedKmh,
            Double fuelPercent,
            Double temperatureC) {

        public TelemetryReading toDomain(Clock clock) {
            require(latitude, "latitude");
            require(longitude, "longitude");
            require(speedKmh, "speedKmh");
            require(fuelPercent, "fuelPercent");
            require(temperatureC, "temperatureC");
            Instant ts;
            try {
                ts = (timestamp == null || timestamp.isBlank()) ? clock.instant() : Instant.parse(timestamp);
            } catch (DateTimeParseException e) {
                throw new ValidationException("timestamp must be ISO-8601 (e.g. 2025-01-01T12:00:00Z)");
            }
            return new TelemetryReading(deviceId, ts, latitude, longitude, speedKmh, fuelPercent, temperatureC);
        }

        private static void require(Double v, String name) {
            if (v == null) throw new ValidationException(name + " is required");
        }
    }
}
