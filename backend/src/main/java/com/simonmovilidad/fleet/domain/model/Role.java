package com.simonmovilidad.fleet.domain.model;

public enum Role {
    /** Sees real device ids and predictive alerts. */
    ADMIN,
    /** Read-only dashboard, masked device ids, no alerts. */
    USER,
    /** Machine identity used by IoT gateways to push telemetry. */
    DEVICE
}
