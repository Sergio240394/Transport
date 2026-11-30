package com.simonmovilidad.fleet.presentation.controller;

import com.simonmovilidad.fleet.application.usecase.FleetQueries;
import com.simonmovilidad.fleet.application.view.Views.AlertView;
import com.simonmovilidad.fleet.application.view.Views.ReadingView;
import com.simonmovilidad.fleet.application.view.Views.VehicleView;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.presentation.dto.Requests.PushTokenRequest;
import com.simonmovilidad.fleet.presentation.security.RequireRoles;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class FleetController {

    private final FleetQueries queries;

    public FleetController(FleetQueries queries) {
        this.queries = queries;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP");
    }

    @RequireRoles({Role.ADMIN, Role.USER})
    @GetMapping("/fleet")
    public List<VehicleView> fleet(AuthPrincipal who) {
        return queries.fleet(who);
    }

    @RequireRoles({Role.ADMIN, Role.USER})
    @GetMapping("/fleet/{ref}/history")
    public List<ReadingView> history(AuthPrincipal who, @PathVariable String ref,
                                     @RequestParam(defaultValue = "60") int minutes) {
        return queries.history(who, ref, minutes);
    }

    @RequireRoles(Role.ADMIN)
    @GetMapping("/alerts")
    public List<AlertView> alerts(AuthPrincipal who, @RequestParam(defaultValue = "50") int limit) {
        return queries.alerts(who, limit);
    }

    @RequireRoles(Role.ADMIN)
    @PostMapping("/alerts/{id}/ack")
    public AlertView acknowledge(AuthPrincipal who, @PathVariable UUID id) {
        return queries.acknowledge(who, id);
    }

    @RequireRoles(Role.ADMIN)
    @PostMapping("/push-tokens")
    public Map<String, String> registerPushToken(AuthPrincipal who, @RequestBody PushTokenRequest body) {
        queries.registerPushToken(who, body.token());
        return Map.of("status", "registered");
    }
}
