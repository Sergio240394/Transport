package com.simonmovilidad.fleet.domain.model;

public record User(String username, String displayName, String passwordHash, Role role) {
}
