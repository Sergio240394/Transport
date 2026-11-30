package com.simonmovilidad.fleet.application.view;

import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.Severity;
import java.time.Instant;
import java.util.UUID;

/** Read models returned to the outside world. Already filtered/masked according to the caller's role. */
public final class Views {

    private Views() {
    }

    /**
     * @param deviceId             masked for non-admins (DEV-****-XC54)
     * @param autonomyHours        predictive data, only populated for admins
     * @param fuelAlert            true when predicted autonomy is under the threshold (admins only)
     */
    public record VehicleView(
            String ref,
            String deviceId,
            String name,
            double latitude,
            double longitude,
            double speedKmh,
            double fuelPercent,
            double temperatureC,
            Instant timestamp,
            Double autonomyHours,
            Double consumptionPctPerHour,
            boolean fuelAlert) {
    }

    public record ReadingView(
            Instant timestamp,
            double latitude,
            double longitude,
            double speedKmh,
            double fuelPercent,
            double temperatureC) {
    }

    public record AlertView(
            UUID id,
            String ref,
            String deviceId,
            String deviceName,
            AlertType type,
            Severity severity,
            String message,
            double value,
            Instant createdAt,
            boolean acknowledged) {
    }

    public record AuthResult(
            String accessToken,
            String refreshToken,
            long expiresInSeconds,
            String username,
            String displayName,
            Role role) {
    }

    public record IngestResult(int accepted, int alertsRaised) {
    }
}
