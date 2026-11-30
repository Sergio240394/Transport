package com.simonmovilidad.fleet.infrastructure.persistence;

import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.Severity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * JPA entities. They live in the infrastructure layer and are mapped to/from the pure domain model by
 * the adapters, so persistence annotations never leak into the domain.
 */
public final class Entities {

    private Entities() {
    }

    @Entity(name = "UserEntity")
    @Table(name = "app_users")
    public static class UserEntity {
        @Id
        @Column(length = 64)
        public String username;
        @Column(name = "display_name", nullable = false)
        public String displayName;
        @Column(name = "password_hash", nullable = false, length = 300)
        public String passwordHash;
        @Enumerated(EnumType.STRING)
        @Column(nullable = false, length = 16)
        public Role role;
    }

    @Entity(name = "DeviceEntity")
    @Table(name = "devices", indexes = @Index(name = "ix_devices_ref", columnList = "ref", unique = true))
    public static class DeviceEntity {
        @Id
        @Column(length = 32)
        public String id;
        @Column(nullable = false, length = 32)
        public String ref;
        @Column(nullable = false, length = 80)
        public String name;
    }

    @Entity(name = "TelemetryEntity")
    @Table(name = "telemetry_readings", indexes = @Index(name = "ix_telemetry_device_ts", columnList = "device_id,ts"))
    public static class TelemetryEntity {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        public Long id;
        @Column(name = "device_id", nullable = false, length = 32)
        public String deviceId;
        @Column(name = "ts", nullable = false)
        public Instant timestamp;
        public double latitude;
        public double longitude;
        @Column(name = "speed_kmh")
        public double speedKmh;
        @Column(name = "fuel_percent")
        public double fuelPercent;
        @Column(name = "temperature_c")
        public double temperatureC;
    }

    @Entity(name = "AlertEntity")
    @Table(name = "alerts", indexes = @Index(name = "ix_alerts_device_type", columnList = "device_id,type,created_at"))
    public static class AlertEntity {
        @Id
        public UUID id;
        @Column(name = "device_id", nullable = false, length = 32)
        public String deviceId;
        @Enumerated(EnumType.STRING)
        @Column(nullable = false, length = 32)
        public AlertType type;
        @Enumerated(EnumType.STRING)
        @Column(nullable = false, length = 16)
        public Severity severity;
        @Column(nullable = false, length = 300)
        public String message;
        @Column(name = "metric_value")
        public double value;
        @Column(name = "created_at", nullable = false)
        public Instant createdAt;
        public boolean acknowledged;
    }

    @Entity(name = "PushTokenEntity")
    @Table(name = "push_tokens")
    public static class PushTokenEntity {
        @Id
        @Column(length = 300)
        public String token;
        @Column(nullable = false, length = 64)
        public String username;
    }
}
