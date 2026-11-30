package com.simonmovilidad.fleet.presentation.controller;

import com.simonmovilidad.fleet.application.usecase.IngestTelemetryUseCase;
import com.simonmovilidad.fleet.application.view.Views.IngestResult;
import com.simonmovilidad.fleet.domain.exception.ValidationException;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.presentation.dto.Requests.TelemetryRequest;
import com.simonmovilidad.fleet.presentation.security.RequireRoles;
import java.time.Clock;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Ingestion endpoints used by IoT gateways (role DEVICE) and admins. */
@RestController
@RequestMapping("/api/telemetry")
@RequireRoles({Role.DEVICE, Role.ADMIN})
public class TelemetryController {

    private final IngestTelemetryUseCase ingest;
    private final Clock clock;

    public TelemetryController(IngestTelemetryUseCase ingest, Clock clock) {
        this.ingest = ingest;
        this.clock = clock;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public IngestResult single(@RequestBody TelemetryRequest body) {
        return ingest.ingest(List.of(body.toDomain(clock)));
    }

    /** Offline gateways flush their buffered samples here. */
    @PostMapping("/batch")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public IngestResult batch(@RequestBody List<TelemetryRequest> body) {
        if (body == null || body.isEmpty()) throw new ValidationException("empty batch");
        return ingest.ingest(body.stream().map(r -> r.toDomain(clock)).toList());
    }
}
