package com.simonmovilidad.fleet.domain.model;

/** Identity extracted from a verified token. */
public record AuthPrincipal(String username, String displayName, Role role) {
    public boolean isAdmin() {
        return role == Role.ADMIN;
    }
}
