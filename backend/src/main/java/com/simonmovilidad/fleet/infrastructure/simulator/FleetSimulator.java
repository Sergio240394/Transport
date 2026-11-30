package com.simonmovilidad.fleet.infrastructure.simulator;

import com.simonmovilidad.fleet.application.usecase.IngestTelemetryUseCase;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.port.DeviceRepository;
import java.time.Clock;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Demo IoT gateway: moves a few vehicles around Bogota and feeds the SAME ingestion use case the real
 * REST endpoint uses. Enabled with {@code fleet.simulator.enabled=true} (default for local demo).
 *
 * <p>Vehicles 5 and 6 are scripted to trip the predictive alert (autonomy &lt; 1h) within ~2 minutes,
 * vehicle 3 overheats periodically, everyone refuels when the tank hits ~2%.
 */
public class FleetSimulator {

    private static final Logger log = LoggerFactory.getLogger(FleetSimulator.class);

    private static final class Vehicle {
        final String id;
        final String name;
        double lat;
        double lon;
        double heading;
        double speed;
        double fuel;
        final double burnPctPerHour;
        double temp = 85;
        final boolean overheats;

        Vehicle(String id, String name, double lat, double lon, double fuel, double burn, boolean overheats) {
            this.id = id;
            this.name = name;
            this.lat = lat;
            this.lon = lon;
            this.fuel = fuel;
            this.burnPctPerHour = burn;
            this.overheats = overheats;
        }
    }

    private final DeviceRepository devices;
    private final IngestTelemetryUseCase ingest;
    private final Clock clock;
    private boolean registered;
    private final Random random = new Random(42);
    private final double intervalSeconds;
    private final List<Vehicle> vehicles = List.of(
            new Vehicle("DEV-A1B2-XC54", "Truck 01", 4.7110, -74.0721, 82, 6, false),
            new Vehicle("DEV-C3D4-LM21", "Van 02", 4.6486, -74.1070, 60, 9, false),
            new Vehicle("DEV-E5F6-QT88", "Truck 03", 4.6097, -74.0817, 47, 12, true),
            new Vehicle("DEV-G7H8-ZK03", "Van 04", 4.6760, -74.0480, 71, 7, false),
            new Vehicle("DEV-J9K0-VB77", "Truck 05", 4.7300, -74.0300, 38, 90, false),   // already under 1h of autonomy
            new Vehicle("DEV-M1N2-RD19", "Van 06", 4.5981, -74.1500, 62, 60, false));  // crosses the 1h line in ~2 min

    public FleetSimulator(DeviceRepository devices, IngestTelemetryUseCase ingest, Clock clock, double intervalSeconds) {
        this.devices = devices;
        this.ingest = ingest;
        this.clock = clock;
        this.intervalSeconds = intervalSeconds;
        vehicles.forEach(v -> {
            v.heading = random.nextDouble() * 360;
            v.speed = 20 + random.nextDouble() * 40;
        });
    }

    @Scheduled(fixedDelayString = "${fleet.simulator.interval-ms:2000}", initialDelay = 3000)
    public void tick() {
        ensureDevicesRegistered();
        double hours = intervalSeconds / 3600.0;
        var now = clock.instant();
        List<TelemetryReading> batch = vehicles.stream().map(v -> advance(v, hours, now)).toList();
        try {
            ingest.ingest(batch);
        } catch (RuntimeException e) {
            log.warn("simulator tick failed: {}", e.getMessage());
        }
    }

    /** Gives the demo vehicles friendly names (auto-registration would use a generic label). */
    private void ensureDevicesRegistered() {
        if (registered) return;
        for (Vehicle v : vehicles) {
            if (devices.findById(v.id).isEmpty()) {
                devices.save(new Device(v.id, UUID.randomUUID().toString().replace("-", "").substring(0, 12), v.name));
            }
        }
        registered = true;
    }

    private TelemetryReading advance(Vehicle v, double hours, java.time.Instant now) {
        v.heading += (random.nextDouble() - 0.5) * 30;
        v.speed = Math.max(0, Math.min(90, v.speed + (random.nextDouble() - 0.5) * 8));
        double km = v.speed * hours;
        double rad = Math.toRadians(v.heading);
        v.lat += (km * Math.cos(rad)) / 111.0;
        v.lon += (km * Math.sin(rad)) / (111.0 * Math.cos(Math.toRadians(v.lat)));
        // keep inside a box around Bogota so the demo map stays tidy
        if (v.lat < 4.55 || v.lat > 4.78 || v.lon < -74.20 || v.lon > -74.00) v.heading += 180;
        v.lat = Math.max(4.55, Math.min(4.78, v.lat));
        v.lon = Math.max(-74.20, Math.min(-74.00, v.lon));

        v.fuel -= v.burnPctPerHour * hours;
        if (v.fuel <= 2) v.fuel = 100; // refuel
        double targetTemp = v.overheats && (now.getEpochSecond() / 60) % 6 == 0 ? 112 : 86 + v.speed / 10;
        v.temp += (targetTemp - v.temp) * 0.3;

        return new TelemetryReading(v.id, now, v.lat, v.lon, round(v.speed), Math.round(v.fuel * 1000.0) / 1000.0, round(v.temp));
    }

    private static double round(double d) {
        return Math.round(d * 100.0) / 100.0;
    }
}
