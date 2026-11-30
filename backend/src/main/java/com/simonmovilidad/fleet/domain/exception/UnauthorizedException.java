package com.simonmovilidad.fleet.domain.exception;

/** Missing / invalid / expired credentials (HTTP 401). */
public class UnauthorizedException extends DomainException {
    public UnauthorizedException(String message) {
        super(message);
    }
}
