package com.simonmovilidad.fleet.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.service.FuelAutonomyCalculator;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class FuelAutonomyCalculatorTest {

    private static final Instant T0 = Instant.parse("2025-01-01T10:00:00Z");
    private final FuelAutonomyCalculator calc = FuelAutonomyCalculator.defaults();

    private static TelemetryReading at(int seconds, double fuel) {
        return new TelemetryReading("DEV-TEST-0001", T0.plusSeconds(seconds), 4.6, -74.0, 40, fuel, 90);
    }

    /** Linear burn: {@code rate} %/h starting from {@code start}%, sampled every 10s for {@code seconds}. */
    private static List<TelemetryReading> burn(double start, double ratePerHour, int seconds) {
        List<TelemetryReading> list = new ArrayList<>();
        for (int s = 0; s <= seconds; s += 10) {
            list.add(at(s, start - ratePerHour * s / 3600.0));
        }
        return list;
    }

    @Test
    void estimatesConsumptionAndAutonomyFromLinearBurn() {
        // 50% left, burning 100%/h  => 0.5h autonomy. Last sample after 120s => fuel = 50 - 100*120/3600.
        List<TelemetryReading> readings = burn(53.3333333, 100, 120);
        FuelPrediction p = calc.predict(readings).orElseThrow();

        assertEquals(100.0, p.consumptionPctPerHour(), 0.5);
        assertEquals(0.5, p.autonomyHours(), 0.01);
    }

    @Test
    void autonomyBelowOneHourMeansAlertRange() {
        FuelPrediction p = calc.predict(burn(30, 60, 180)).orElseThrow();
        assertTrue(p.autonomyHours() < 1.0, "expected < 1h but was " + p.autonomyHours());
    }

    @Test
    void healthyVehicleHasAutonomyAboveOneHour() {
        FuelPrediction p = calc.predict(burn(80, 6, 180)).orElseThrow();
        assertTrue(p.autonomyHours() > 1.0);
    }

    @Test
    void noPredictionWithTooFewSamples() {
        assertEquals(Optional.empty(), calc.predict(List.of(at(0, 50), at(30, 49.9))));
    }

    @Test
    void noPredictionWhenSamplesSpanTooLittleTime() {
        assertEquals(Optional.empty(), calc.predict(List.of(at(0, 50), at(10, 49.9), at(20, 49.8))));
    }

    @Test
    void noPredictionWhenFuelIsStable() {
        assertEquals(Optional.empty(), calc.predict(burn(50, 0, 120)));
    }

    @Test
    void noPredictionWhenFuelIsIncreasing() {
        assertEquals(Optional.empty(), calc.predict(burn(50, -30, 120)));
    }

    @Test
    void refuelEventResetsTheRegressionWindow() {
        // 30s of heavy burn, then refuel to 100%, then slow burn (6%/h). Must NOT be dragged by the old segment.
        List<TelemetryReading> readings = new ArrayList<>(burn(40, 200, 30));
        List<TelemetryReading> afterRefuel = new ArrayList<>();
        for (int s = 40; s <= 200; s += 10) afterRefuel.add(at(s, 100 - 6 * (s - 40) / 3600.0));
        readings.addAll(afterRefuel);

        FuelPrediction p = calc.predict(readings).orElseThrow();
        assertEquals(6.0, p.consumptionPctPerHour(), 0.5);
        assertTrue(p.autonomyHours() > 10);
    }

    @Test
    void inputOrderDoesNotMatter() {
        List<TelemetryReading> readings = burn(30, 60, 180);
        FuelPrediction ordered = calc.predict(readings).orElseThrow();
        Collections.shuffle(readings, new java.util.Random(7));
        FuelPrediction shuffled = calc.predict(readings).orElseThrow();
        assertEquals(ordered.autonomyHours(), shuffled.autonomyHours(), 1e-9);
    }
}
