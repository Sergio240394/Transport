package com.simonmovilidad.fleet.infrastructure.persistence;

import com.simonmovilidad.fleet.domain.model.AlertType;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.AlertEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.DeviceEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.PushTokenEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.TelemetryEntity;
import com.simonmovilidad.fleet.infrastructure.persistence.Entities.UserEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** Spring Data interfaces (framework detail, never exposed outside the persistence package). */
public final class JpaRepositories {

    private JpaRepositories() {
    }

    public interface UserJpa extends JpaRepository<UserEntity, String> {
    }

    public interface DeviceJpa extends JpaRepository<DeviceEntity, String> {
        Optional<DeviceEntity> findByRef(String ref);
    }

    public interface TelemetryJpa extends JpaRepository<TelemetryEntity, Long> {
        List<TelemetryEntity> findByDeviceIdAndTimestampGreaterThanEqualOrderByTimestampAsc(String deviceId, Instant since);

        Optional<TelemetryEntity> findFirstByDeviceIdOrderByTimestampDesc(String deviceId);

        @Modifying
        @Query("delete from TelemetryEntity t where t.timestamp < :cutoff")
        int deleteOlderThan(Instant cutoff);
    }

    public interface AlertJpa extends JpaRepository<AlertEntity, UUID> {
        List<AlertEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);

        Optional<AlertEntity> findFirstByDeviceIdAndTypeOrderByCreatedAtDesc(String deviceId, AlertType type);
    }

    public interface PushTokenJpa extends JpaRepository<PushTokenEntity, String> {
    }
}
