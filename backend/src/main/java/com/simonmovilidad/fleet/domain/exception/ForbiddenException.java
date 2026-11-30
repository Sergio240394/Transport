package com.simonmovilidad.fleet.domain.exception;

/** Authenticated but not allowed (HTTP 403). */
public class ForbiddenException extends DomainException {
    public ForbiddenException(String message) {
        super(message);
    }
}
