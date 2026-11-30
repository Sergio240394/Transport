package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.TelemetryReading;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TelemetryRepository {
    void saveAll(List<TelemetryReading> readings);

    /** Readings with timestamp greater or equal to since, ascending. */
    List<TelemetryReading> findSince(String deviceId, Instant since);

    Optional<TelemetryReading> findLatest(String deviceId);

    long deleteOlderThan(Instant cutoff);
}
