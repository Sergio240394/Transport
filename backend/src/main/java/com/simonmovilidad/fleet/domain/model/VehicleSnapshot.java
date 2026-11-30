package com.simonmovilidad.fleet.domain.model;

import java.util.Optional;

/** Latest known state of a vehicle plus its fuel forecast. */
public record VehicleSnapshot(Device device, TelemetryReading latest, Optional<FuelPrediction> prediction) {
}
