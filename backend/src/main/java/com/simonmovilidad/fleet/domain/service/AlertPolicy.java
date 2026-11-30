package com.simonmovilidad.fleet.domain.service;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.Severity;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

/** Business rules that decide WHEN an alert is raised (thresholds + de-duplication cooldown). */
public class AlertPolicy {

    private final double autonomyThresholdHours;
    private final double criticalAutonomyHours;
    private final double temperatureThresholdC;
    private final Duration cooldown;

    public AlertPolicy(double autonomyThresholdHours, double criticalAutonomyHours,
                       double temperatureThresholdC, Duration cooldown) {
        this.autonomyThresholdHours = autonomyThresholdHours;
        this.criticalAutonomyHours = criticalAutonomyHours;
        this.temperatureThresholdC = temperatureThresholdC;
        this.cooldown = cooldown;
    }

    public static AlertPolicy defaults() {
        return new AlertPolicy(1.0, 0.25, 105.0, Duration.ofMinutes(10));
    }

    public boolean isFuelAlert(Optional<FuelPrediction> prediction) {
        return prediction.filter(p -> p.autonomyHours() < autonomyThresholdHours).isPresent();
    }

    /**
     * @param lastByType returns the most recent alert of a type for this device (for cooldown checks)
     */
    public List<Alert> evaluate(TelemetryReading reading, Optional<FuelPrediction> prediction,
                                Function<AlertType, Optional<Alert>> lastByType) {
        List<Alert> raised = new ArrayList<>();
        Instant now = reading.timestamp();

        prediction.filter(p -> p.autonomyHours() < autonomyThresholdHours).ifPresent(p -> {
            if (!inCooldown(lastByType.apply(AlertType.FUEL_AUTONOMY_LOW), now)) {
                Severity sev = p.autonomyHours() < criticalAutonomyHours ? Severity.CRITICAL : Severity.WARNING;
                int minutes = (int) Math.round(p.autonomyHours() * 60);
                raised.add(new Alert(UUID.randomUUID(), reading.deviceId(), AlertType.FUEL_AUTONOMY_LOW, sev,
                        "Autonomía de combustible menor a 1 h: quedan ~" + minutes + " min ("
                                + round1(p.fuelPercent()) + "% con consumo de " + round1(p.consumptionPctPerHour()) + "%/h)",
                        p.autonomyHours(), now, false));
            }
        });

        if (reading.temperatureC() >= temperatureThresholdC
                && !inCooldown(lastByType.apply(AlertType.TEMPERATURE_HIGH), now)) {
            raised.add(new Alert(UUID.randomUUID(), reading.deviceId(), AlertType.TEMPERATURE_HIGH, Severity.CRITICAL,
                    "Temperatura del motor alta: " + round1(reading.temperatureC()) + " °C",
                    reading.temperatureC(), now, false));
        }
        return raised;
    }

    private boolean inCooldown(Optional<Alert> last, Instant now) {
        return last.filter(a -> Duration.between(a.createdAt(), now).compareTo(cooldown) < 0).isPresent();
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
