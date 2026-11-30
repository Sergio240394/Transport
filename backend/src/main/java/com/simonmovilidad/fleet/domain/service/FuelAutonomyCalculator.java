package com.simonmovilidad.fleet.domain.service;

import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Predictive fuel model.
 *
 * <p>Estimates the burn rate with an ordinary-least-squares line fitted to (time, fuel%) samples and
 * divides the current level by that rate to obtain the remaining autonomy:
 *
 * <pre>autonomyHours = fuelPercent / consumptionPctPerHour</pre>
 *
 * <p>Robustness rules: only the trailing segment after the last refuel (fuel jump) is used, at least
 * {@code minSamples} samples spanning {@code minSpan} are required, and non-consuming trends
 * (idle / refuelling / sensor noise) yield no prediction instead of a bogus "infinite" value.
 * The class is pure (no I/O, no clock) so it is trivially unit-testable.
 */
public class FuelAutonomyCalculator {

    private final int minSamples;
    private final Duration minSpan;
    private final double refuelJumpPercent;
    private final double minConsumptionPctPerHour;

    public FuelAutonomyCalculator(int minSamples, Duration minSpan, double refuelJumpPercent,
                                  double minConsumptionPctPerHour) {
        this.minSamples = minSamples;
        this.minSpan = minSpan;
        this.refuelJumpPercent = refuelJumpPercent;
        this.minConsumptionPctPerHour = minConsumptionPctPerHour;
    }

    public static FuelAutonomyCalculator defaults() {
        return new FuelAutonomyCalculator(3, Duration.ofSeconds(60), 2.0, 0.1);
    }

    /** @param readings samples of ONE device, any order. */
    public Optional<FuelPrediction> predict(List<TelemetryReading> readings) {
        List<TelemetryReading> segment = trailingSegmentSinceLastRefuel(readings);
        if (segment.size() < minSamples) return Optional.empty();

        TelemetryReading first = segment.get(0);
        TelemetryReading last = segment.get(segment.size() - 1);
        if (Duration.between(first.timestamp(), last.timestamp()).compareTo(minSpan) < 0) return Optional.empty();

        // x = hours since first sample, y = fuel %
        int n = segment.size();
        double sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        for (TelemetryReading r : segment) {
            double x = Duration.between(first.timestamp(), r.timestamp()).toMillis() / 3_600_000.0;
            double y = r.fuelPercent();
            sumX += x;
            sumY += y;
            sumXY += x * y;
            sumXX += x * x;
        }
        double denominator = n * sumXX - sumX * sumX;
        if (denominator <= 0) return Optional.empty();

        double slope = (n * sumXY - sumX * sumY) / denominator; // % per hour (negative when burning)
        double consumption = -slope;
        if (consumption < minConsumptionPctPerHour) return Optional.empty();

        double fuel = last.fuelPercent();
        return Optional.of(new FuelPrediction(consumption, fuel / consumption, fuel));
    }

    private List<TelemetryReading> trailingSegmentSinceLastRefuel(List<TelemetryReading> readings) {
        List<TelemetryReading> sorted = new ArrayList<>(readings);
        sorted.sort((a, b) -> a.timestamp().compareTo(b.timestamp()));
        int start = 0;
        for (int i = 1; i < sorted.size(); i++) {
            if (sorted.get(i).fuelPercent() - sorted.get(i - 1).fuelPercent() > refuelJumpPercent) {
                start = i;
            }
        }
        return sorted.subList(start, sorted.size());
    }
}
