package com.simonmovilidad.fleet.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.Severity;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.service.AlertPolicy;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AlertPolicyTest {

    private static final Instant NOW = Instant.parse("2025-01-01T10:00:00Z");
    private final AlertPolicy policy = AlertPolicy.defaults();

    private static TelemetryReading reading(double temp) {
        return new TelemetryReading("DEV-TEST-0001", NOW, 4.6, -74.0, 30, 40, temp);
    }

    @Test
    void raisesFuelAlertWhenAutonomyUnderOneHour() {
        List<Alert> alerts = policy.evaluate(reading(80), Optional.of(new FuelPrediction(60, 0.5, 30)), t -> Optional.empty());
        assertEquals(1, alerts.size());
        assertEquals(AlertType.FUEL_AUTONOMY_LOW, alerts.get(0).type());
        assertEquals(Severity.WARNING, alerts.get(0).severity());
    }

    @Test
    void criticalWhenUnderFifteenMinutes() {
        List<Alert> alerts = policy.evaluate(reading(80), Optional.of(new FuelPrediction(120, 0.1, 12)), t -> Optional.empty());
        assertEquals(Severity.CRITICAL, alerts.get(0).severity());
    }

    @Test
    void noAlertWhenAutonomyAtOrAboveOneHour() {
        assertTrue(policy.evaluate(reading(80), Optional.of(new FuelPrediction(10, 1.0, 10)), t -> Optional.empty()).isEmpty());
        assertTrue(policy.evaluate(reading(80), Optional.empty(), t -> Optional.empty()).isEmpty());
    }

    @Test
    void cooldownSuppressesDuplicateAlerts() {
        Alert recent = new Alert(UUID.randomUUID(), "DEV-TEST-0001", AlertType.FUEL_AUTONOMY_LOW, Severity.WARNING,
                "x", 0.5, NOW.minusSeconds(120), false);
        List<Alert> alerts = policy.evaluate(reading(80), Optional.of(new FuelPrediction(60, 0.5, 30)), t -> Optional.of(recent));
        assertTrue(alerts.isEmpty());
    }

    @Test
    void alertsAgainAfterCooldownExpires() {
        Alert old = new Alert(UUID.randomUUID(), "DEV-TEST-0001", AlertType.FUEL_AUTONOMY_LOW, Severity.WARNING,
                "x", 0.5, NOW.minusSeconds(11 * 60), false);
        List<Alert> alerts = policy.evaluate(reading(80), Optional.of(new FuelPrediction(60, 0.5, 30)), t -> Optional.of(old));
        assertEquals(1, alerts.size());
    }

    @Test
    void raisesTemperatureAlert() {
        List<Alert> alerts = policy.evaluate(reading(110), Optional.empty(), t -> Optional.empty());
        assertEquals(AlertType.TEMPERATURE_HIGH, alerts.get(0).type());
    }
}
