package com.simonmovilidad.fleet.presentation.error;

import com.simonmovilidad.fleet.domain.exception.DomainException;
import com.simonmovilidad.fleet.domain.exception.ForbiddenException;
import com.simonmovilidad.fleet.domain.exception.NotFoundException;
import com.simonmovilidad.fleet.domain.exception.UnauthorizedException;
import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Translates domain errors to a uniform JSON error body. */
@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(DomainException.class)
    public ResponseEntity<Map<String, Object>> domain(DomainException e) {
        HttpStatus status = HttpStatus.BAD_REQUEST; // ValidationException and any other rule violation
        if (e instanceof UnauthorizedException) status = HttpStatus.UNAUTHORIZED;
        else if (e instanceof ForbiddenException) status = HttpStatus.FORBIDDEN;
        else if (e instanceof NotFoundException) status = HttpStatus.NOT_FOUND;
        return body(status, e.getMessage());
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, IllegalArgumentException.class})
    public ResponseEntity<Map<String, Object>> malformed(Exception e) {
        return body(HttpStatus.BAD_REQUEST, "malformed request");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> unexpected(Exception e) {
        log.error("unexpected error", e);
        return body(HttpStatus.INTERNAL_SERVER_ERROR, "internal error");
    }

    private static ResponseEntity<Map<String, Object>> body(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of(
                "status", status.value(),
                "error", status.getReasonPhrase(),
                "message", message,
                "timestamp", Instant.now().toString()));
    }
}
