package com.simonmovilidad.fleet.domain.model;

import java.time.Instant;
import java.util.UUID;

public record Alert(
        UUID id,
        String deviceId,
        AlertType type,
        Severity severity,
        String message,
        double value,
        Instant createdAt,
        boolean acknowledged) {

    public Alert acknowledge() {
        return new Alert(id, deviceId, type, severity, message, value, createdAt, true);
    }
}
