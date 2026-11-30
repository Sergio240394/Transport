package com.simonmovilidad.fleet.domain.service;

/**
 * Privacy rule: non-admins must never see the real hardware id.
 * {@code DEV-A1B2-XC54 -> DEV-****-XC54}. Ids without the 3-part shape keep only their last 4 chars.
 */
public final class DeviceIdMasker {

    private DeviceIdMasker() {
    }

    public static String mask(String deviceId) {
        if (deviceId == null || deviceId.isBlank()) return "****";
        String[] parts = deviceId.split("-");
        if (parts.length >= 3) {
            return parts[0] + "-****-" + parts[parts.length - 1];
        }
        return deviceId.length() > 4 ? "****" + deviceId.substring(deviceId.length() - 4) : "****";
    }
}
