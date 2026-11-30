package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.Device;
import java.util.List;

/** Outbound port: mobile push notifications for admins. */
public interface PushNotifier {
    void notifyAlert(Alert alert, Device device, List<String> tokens);
}
