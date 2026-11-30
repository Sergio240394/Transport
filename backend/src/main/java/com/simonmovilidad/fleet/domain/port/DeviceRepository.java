package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.Device;
import java.util.List;
import java.util.Optional;

public interface DeviceRepository {
    Optional<Device> findById(String id);

    Optional<Device> findByRef(String ref);

    List<Device> findAll();

    Device save(Device device);
}
