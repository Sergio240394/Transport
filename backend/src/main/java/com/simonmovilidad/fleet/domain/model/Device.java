package com.simonmovilidad.fleet.domain.model;

/**
 * @param id   real hardware identifier (e.g. DEV-A1B2-XC54). Sensitive: masked for non-admins.
 * @param ref  opaque public reference used in URLs so the real id never leaks.
 * @param name human friendly label (plate / alias)
 */
public record Device(String id, String ref, String name) {
}
