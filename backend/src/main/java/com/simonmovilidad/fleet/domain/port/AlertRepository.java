package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AlertType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AlertRepository {
    Alert save(Alert alert);

    Optional<Alert> findById(UUID id);

    /** Newest first. */
    List<Alert> findRecent(int limit);

    Optional<Alert> findLatest(String deviceId, AlertType type);
}
