package com.simonmovilidad.fleet.infrastructure.persistence;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import com.simonmovilidad.fleet.domain.model.User;
import com.simonmovilidad.fleet.domain.port.AlertRepository;
import com.simonmovilidad.fleet.domain.port.DeviceRepository;
import com.simonmovilidad.fleet.domain.port.PushTokenRepository;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import com.simonmovilidad.fleet.domain.port.UserRepository;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.AlertEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.DeviceEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.PushTokenEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.TelemetryEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.UserEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.JpaRepositories.AlertJpa;
import com.simonmovilidad.fleet.infrastructure.persistence.JpaRepositories.DeviceJpa;
import com.simonmovilidad.fleet.infrastructure.persistence.JpaRepositories.PushTokenJpa;
import com.simonmovilidad.fleet.infrastructure.persistence.JpaRepositories.TelemetryJpa;
import com.simonmovilidad.fleet.infrastructure.persistence.JpaRepositories.UserJpa;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Adapters implementing the domain ports on top of Spring Data JPA. */
public final class Adapters {

    private Adapters() {
    }

    @Component
    public static class UserAdapter implements UserRepository {
        private final UserJpa jpa;

        public UserAdapter(UserJpa jpa) {
            this.jpa = jpa;
        }

        @Override
        public Optional<User> findByUsername(String username) {
            return jpa.findById(username).map(e -> new User(e.username, e.displayName, e.passwordHash, e.role));
        }

        @Override
        public void save(User u) {
            UserEntity e = new UserEntity();
            e.username = u.username();
            e.displayName = u.displayName();
            e.passwordHash = u.passwordHash();
            e.role = u.role();
            jpa.save(e);
        }

        @Override
        public long count() {
            return jpa.count();
        }
    }

    @Component
    public static class DeviceAdapter implements DeviceRepository {
        private final DeviceJpa jpa;

        public DeviceAdapter(DeviceJpa jpa) {
            this.jpa = jpa;
        }

        @Override
        public Optional<Device> findById(String id) {
            return jpa.findById(id).map(DeviceAdapter::toDomain);
        }

        @Override
        public Optional<Device> findByRef(String ref) {
            return jpa.findByRef(ref).map(DeviceAdapter::toDomain);
        }

        @Override
        public List<Device> findAll() {
            return jpa.findAll().stream().map(DeviceAdapter::toDomain).toList();
        }

        @Override
        public Device save(Device d) {
            DeviceEntity e = new DeviceEntity();
            e.id = d.id();
            e.ref = d.ref();
            e.name = d.name();
            return toDomain(jpa.save(e));
        }

        private static Device toDomain(DeviceEntity e) {
            return new Device(e.id, e.ref, e.name);
        }
    }

    @Component
    public static class TelemetryAdapter implements TelemetryRepository {
        private final TelemetryJpa jpa;

        public TelemetryAdapter(TelemetryJpa jpa) {
            this.jpa = jpa;
        }

        @Override
        public void saveAll(List<TelemetryReading> readings) {
            jpa.saveAll(readings.stream().map(TelemetryAdapter::toEntity).toList());
        }

        @Override
        public List<TelemetryReading> findSince(String deviceId, Instant since) {
            return jpa.findByDeviceIdAndTimestampGreaterThanEqualOrderByTimestampAsc(deviceId, since).stream()
                    .map(TelemetryAdapter::toDomain).toList();
        }

        @Override
        public Optional<TelemetryReading> findLatest(String deviceId) {
            return jpa.findFirstByDeviceIdOrderByTimestampDesc(deviceId).map(TelemetryAdapter::toDomain);
        }

        @Override
        @Transactional
        public long deleteOlderThan(Instant cutoff) {
            return jpa.deleteOlderThan(cutoff);
        }

        private static TelemetryEntity toEntity(TelemetryReading r) {
            TelemetryEntity e = new TelemetryEntity();
            e.deviceId = r.deviceId();
            e.timestamp = r.timestamp();
            e.latitude = r.latitude();
            e.longitude = r.longitude();
            e.speedKmh = r.speedKmh();
            e.fuelPercent = r.fuelPercent();
            e.temperatureC = r.temperatureC();
            return e;
        }

        private static TelemetryReading toDomain(TelemetryEntity e) {
            return new TelemetryReading(e.deviceId, e.timestamp, e.latitude, e.longitude, e.speedKmh, e.fuelPercent,
                    e.temperatureC);
        }
    }

    @Component
    public static class AlertAdapter implements AlertRepository {
        private final AlertJpa jpa;

        public AlertAdapter(AlertJpa jpa) {
            this.jpa = jpa;
        }

        @Override
        public Alert save(Alert a) {
            AlertEntity e = new AlertEntity();
            e.id = a.id();
            e.deviceId = a.deviceId();
            e.type = a.type();
            e.severity = a.severity();
            e.message = a.message();
            e.value = a.value();
            e.createdAt = a.createdAt();
            e.acknowledged = a.acknowledged();
            return toDomain(jpa.save(e));
        }

        @Override
        public Optional<Alert> findById(UUID id) {
            return jpa.findById(id).map(AlertAdapter::toDomain);
        }

        @Override
        public List<Alert> findRecent(int limit) {
            return jpa.findAllByOrderByCreatedAtDesc(PageRequest.of(0, limit)).stream()
                    .map(AlertAdapter::toDomain).toList();
        }

        @Override
        public Optional<Alert> findLatest(String deviceId, AlertType type) {
            return jpa.findFirstByDeviceIdAndTypeOrderByCreatedAtDesc(deviceId, type).map(AlertAdapter::toDomain);
        }

        private static Alert toDomain(AlertEntity e) {
            return new Alert(e.id, e.deviceId, e.type, e.severity, e.message, e.value, e.createdAt, e.acknowledged);
        }
    }

    @Component
    public static class PushTokenAdapter implements PushTokenRepository {
        private final PushTokenJpa jpa;

        public PushTokenAdapter(PushTokenJpa jpa) {
            this.jpa = jpa;
        }

        @Override
        public void save(String token, String username) {
            PushTokenEntity e = new PushTokenEntity();
            e.token = token;
            e.username = username;
            jpa.save(e);
        }

        @Override
        public List<String> findAllTokens() {
            return jpa.findAll().stream().map(e -> e.token).toList();
        }
    }
}
