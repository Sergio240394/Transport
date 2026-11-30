package com.simonmovilidad.fleet.application.usecase;

import com.simonmovilidad.fleet.application.view.FleetPresenter;
import com.simonmovilidad.fleet.application.view.Views.AlertView;
import com.simonmovilidad.fleet.application.view.Views.ReadingView;
import com.simonmovilidad.fleet.application.view.Views.VehicleView;
import com.simonmovilidad.fleet.domain.exception.ForbiddenException;
import com.simonmovilidad.fleet.domain.exception.NotFoundException;
import com.simonmovilidad.fleet.domain.exception.ValidationException;
import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.port.AlertRepository;
import com.simonmovilidad.fleet.domain.port.DeviceRepository;
import com.simonmovilidad.fleet.domain.port.PushTokenRepository;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;

/** Read side of the system: fleet snapshot, history, alerts and admin-only operations. */
@Transactional
public class FleetQueries {

    private static final int MAX_HISTORY_POINTS = 600;
    private static final int MAX_HISTORY_MINUTES = 24 * 60;

    private final DeviceRepository devices;
    private final TelemetryRepository telemetry;
    private final AlertRepository alerts;
    private final PushTokenRepository pushTokens;
    private final VehicleSnapshotService snapshots;
    private final FleetPresenter presenter;
    private final Clock clock;

    public FleetQueries(DeviceRepository devices, TelemetryRepository telemetry, AlertRepository alerts,
                        PushTokenRepository pushTokens, VehicleSnapshotService snapshots, FleetPresenter presenter,
                        Clock clock) {
        this.devices = devices;
        this.telemetry = telemetry;
        this.alerts = alerts;
        this.pushTokens = pushTokens;
        this.snapshots = snapshots;
        this.presenter = presenter;
        this.clock = clock;
    }

    public List<VehicleView> fleet(AuthPrincipal who) {
        return devices.findAll().stream()
                .map(snapshots::snapshotOf)
                .flatMap(java.util.Optional::stream)
                .map(s -> presenter.vehicle(s, who.role()))
                .toList();
    }

    /** History is down-sampled (uniform stride) so a 24h window never ships thousands of points. */
    public List<ReadingView> history(AuthPrincipal who, String ref, int minutes) {
        if (minutes < 1 || minutes > MAX_HISTORY_MINUTES) {
            throw new ValidationException("minutes must be between 1 and " + MAX_HISTORY_MINUTES);
        }
        Device device = devices.findByRef(ref).orElseThrow(() -> new NotFoundException("vehicle not found"));
        List<TelemetryReading> rows = telemetry.findSince(device.id(), clock.instant().minus(Duration.ofMinutes(minutes)));
        int stride = Math.max(1, (int) Math.ceil(rows.size() / (double) MAX_HISTORY_POINTS));
        return java.util.stream.IntStream.range(0, rows.size())
                .filter(i -> i % stride == 0 || i == rows.size() - 1)
                .mapToObj(rows::get)
                .map(presenter::reading)
                .toList();
    }

    public List<AlertView> alerts(AuthPrincipal who, int limit) {
        requireAdmin(who);
        int safe = Math.min(Math.max(limit, 1), 200);
        return alerts.findRecent(safe).stream().map(this::toView).toList();
    }

    public AlertView acknowledge(AuthPrincipal who, UUID id) {
        requireAdmin(who);
        Alert alert = alerts.findById(id).orElseThrow(() -> new NotFoundException("alert not found"));
        return toView(alerts.save(alert.acknowledge()));
    }

    public void registerPushToken(AuthPrincipal who, String token) {
        requireAdmin(who);
        if (token == null || token.isBlank() || token.length() > 300) throw new ValidationException("invalid token");
        pushTokens.save(token, who.username());
    }

    private AlertView toView(Alert a) {
        Device d = devices.findById(a.deviceId()).orElse(new Device(a.deviceId(), "unknown", a.deviceId()));
        return presenter.alert(a, d);
    }

    private void requireAdmin(AuthPrincipal who) {
        if (!who.isAdmin()) throw new ForbiddenException("admin role required");
    }
}
