package com.simonmovilidad.fleet.domain.exception;

/** Base type for every business-rule violation. Mapped to HTTP errors by the presentation layer. */
public abstract class DomainException extends RuntimeException {
    protected DomainException(String message) {
        super(message);
    }
}
