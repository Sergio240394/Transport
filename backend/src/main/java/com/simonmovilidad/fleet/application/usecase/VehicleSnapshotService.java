package com.simonmovilidad.fleet.application.usecase;

import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.model.VehicleSnapshot;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import com.simonmovilidad.fleet.domain.service.FuelAutonomyCalculator;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

/** Builds the current picture of one vehicle: last reading + fuel forecast over a sliding window. */
public class VehicleSnapshotService {

    private final TelemetryRepository telemetry;
    private final FuelAutonomyCalculator calculator;
    private final Duration window;

    public VehicleSnapshotService(TelemetryRepository telemetry, FuelAutonomyCalculator calculator, Duration window) {
        this.telemetry = telemetry;
        this.calculator = calculator;
        this.window = window;
    }

    public Optional<VehicleSnapshot> snapshotOf(Device device) {
        return telemetry.findLatest(device.id()).map(latest -> {
            // Window is anchored on the latest reading (not "now") so offline vehicles keep their last forecast.
            List<TelemetryReading> recent = telemetry.findSince(device.id(), latest.timestamp().minus(window));
            Optional<FuelPrediction> prediction = calculator.predict(recent);
            return new VehicleSnapshot(device, latest, prediction);
        });
    }
}
