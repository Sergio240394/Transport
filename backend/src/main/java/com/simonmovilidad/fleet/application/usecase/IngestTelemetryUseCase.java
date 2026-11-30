package com.simonmovilidad.fleet.application.usecase;

import com.simonmovilidad.fleet.application.view.Views.IngestResult;
import com.simonmovilidad.fleet.domain.exception.ValidationException;
import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.model.VehicleSnapshot;
import com.simonmovilidad.fleet.domain.port.AlertRepository;
import com.simonmovilidad.fleet.domain.port.DeviceRepository;
import com.simonmovilidad.fleet.domain.port.PushNotifier;
import com.simonmovilidad.fleet.domain.port.PushTokenRepository;
import com.simonmovilidad.fleet.domain.port.RealtimePublisher;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import com.simonmovilidad.fleet.domain.service.AlertPolicy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Transactional;

/**
 * Core use case: persist sensor samples, refresh the fuel forecast, raise alerts and notify clients.
 *
 * <p>Accepts a batch so devices that were offline can flush their buffered samples. Samples are all
 * stored, but the forecast / alerting / broadcast is evaluated once per device on its newest state.
 */
@Transactional
public class IngestTelemetryUseCase {

    private static final int MAX_BATCH = 1000;
    private static final Duration MAX_FUTURE_SKEW = Duration.ofMinutes(5);

    private final DeviceRepository devices;
    private final TelemetryRepository telemetry;
    private final AlertRepository alerts;
    private final PushTokenRepository pushTokens;
    private final VehicleSnapshotService snapshots;
    private final AlertPolicy alertPolicy;
    private final RealtimePublisher realtime;
    private final PushNotifier pushNotifier;
    private final Clock clock;

    public IngestTelemetryUseCase(DeviceRepository devices, TelemetryRepository telemetry, AlertRepository alerts,
                                  PushTokenRepository pushTokens, VehicleSnapshotService snapshots,
                                  AlertPolicy alertPolicy, RealtimePublisher realtime, PushNotifier pushNotifier,
                                  Clock clock) {
        this.devices = devices;
        this.telemetry = telemetry;
        this.alerts = alerts;
        this.pushTokens = pushTokens;
        this.snapshots = snapshots;
        this.alertPolicy = alertPolicy;
        this.realtime = realtime;
        this.pushNotifier = pushNotifier;
        this.clock = clock;
    }

    public IngestResult ingest(List<TelemetryReading> readings) {
        if (readings == null || readings.isEmpty()) throw new ValidationException("at least one reading is required");
        if (readings.size() > MAX_BATCH) throw new ValidationException("batch too large (max " + MAX_BATCH + ")");

        Instant limit = clock.instant().plus(MAX_FUTURE_SKEW);
        for (TelemetryReading r : readings) {
            if (r.timestamp().isAfter(limit)) throw new ValidationException("timestamp is in the future");
        }

        Map<String, List<TelemetryReading>> byDevice = readings.stream()
                .collect(Collectors.groupingBy(TelemetryReading::deviceId, TreeMap::new, Collectors.toList()));

        int raised = 0;
        for (Map.Entry<String, List<TelemetryReading>> entry : byDevice.entrySet()) {
            Device device = devices.findById(entry.getKey()).orElseGet(() -> register(entry.getKey()));
            List<TelemetryReading> sorted = entry.getValue().stream()
                    .sorted(Comparator.comparing(TelemetryReading::timestamp)).toList();
            telemetry.saveAll(sorted);
            raised += evaluate(device);
        }
        return new IngestResult(readings.size(), raised);
    }

    private Device register(String deviceId) {
        String ref = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        // Default name must not embed the real id (it is shown to non-admins).
        return devices.save(new Device(deviceId, ref, "Vehicle " + ref.substring(0, 4).toUpperCase()));
    }

    private int evaluate(Device device) {
        Optional<VehicleSnapshot> maybe = snapshots.snapshotOf(device);
        if (maybe.isEmpty()) return 0;
        VehicleSnapshot snapshot = maybe.get();

        realtime.publishTelemetry(snapshot);

        List<Alert> raised = alertPolicy.evaluate(snapshot.latest(), snapshot.prediction(),
                type -> alerts.findLatest(device.id(), type));
        for (Alert alert : raised) {
            Alert saved = alerts.save(alert);
            realtime.publishAlert(saved, device);
            List<String> tokens = pushTokens.findAllTokens();
            if (!tokens.isEmpty()) pushNotifier.notifyAlert(saved, device, tokens);
        }
        return raised.size();
    }
}
