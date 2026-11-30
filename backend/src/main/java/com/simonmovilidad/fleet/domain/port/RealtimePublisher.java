package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.VehicleSnapshot;

/** Outbound port: push live updates to connected clients (implemented with WebSockets). */
public interface RealtimePublisher {
    void publishTelemetry(VehicleSnapshot snapshot);

    void publishAlert(Alert alert, Device device);
}
