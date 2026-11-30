package com.simonmovilidad.fleet.application.view;

import com.simonmovilidad.fleet.application.view.Views.AlertView;
import com.simonmovilidad.fleet.application.view.Views.ReadingView;
import com.simonmovilidad.fleet.application.view.Views.VehicleView;
import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.FuelPrediction;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.model.VehicleSnapshot;
import com.simonmovilidad.fleet.domain.service.AlertPolicy;
import com.simonmovilidad.fleet.domain.service.DeviceIdMasker;
import java.util.Optional;

/**
 * Single place where role-based visibility is decided (privacy masking + predictive data).
 * REST controllers and the WebSocket broadcaster both go through it, so the two channels can never
 * disagree about what a non-admin may see.
 */
public class FleetPresenter {

    private final AlertPolicy alertPolicy;

    public FleetPresenter(AlertPolicy alertPolicy) {
        this.alertPolicy = alertPolicy;
    }

    public String displayId(String deviceId, Role role) {
        return role == Role.ADMIN ? deviceId : DeviceIdMasker.mask(deviceId);
    }

    public VehicleView vehicle(VehicleSnapshot snapshot, Role role) {
        Device d = snapshot.device();
        TelemetryReading r = snapshot.latest();
        boolean admin = role == Role.ADMIN;
        Optional<FuelPrediction> prediction = admin ? snapshot.prediction() : Optional.empty();
        return new VehicleView(
                d.ref(),
                displayId(d.id(), role),
                d.name(),
                r.latitude(),
                r.longitude(),
                r.speedKmh(),
                r.fuelPercent(),
                r.temperatureC(),
                r.timestamp(),
                prediction.map(FuelPrediction::autonomyHours).orElse(null),
                prediction.map(FuelPrediction::consumptionPctPerHour).orElse(null),
                admin && alertPolicy.isFuelAlert(prediction));
    }

    public ReadingView reading(TelemetryReading r) {
        return new ReadingView(r.timestamp(), r.latitude(), r.longitude(), r.speedKmh(), r.fuelPercent(),
                r.temperatureC());
    }

    /** Alerts are admin-only, so ids are never masked here. */
    public AlertView alert(Alert a, Device d) {
        return new AlertView(a.id(), d.ref(), d.id(), d.name(), a.type(), a.severity(), a.message(), a.value(),
                a.createdAt(), a.acknowledged());
    }
}
