package com.simonmovilidad.fleet.infrastructure.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.simonmovilidad.fleet.application.usecase.AuthUseCase;
import com.simonmovilidad.fleet.application.usecase.FleetQueries;
import com.simonmovilidad.fleet.application.usecase.IngestTelemetryUseCase;
import com.simonmovilidad.fleet.application.usecase.VehicleSnapshotService;
import com.simonmovilidad.fleet.application.view.FleetPresenter;
import com.simonmovilidad.fleet.domain.port.AlertRepository;
import com.simonmovilidad.fleet.domain.port.DeviceRepository;
import com.simonmovilidad.fleet.domain.port.PasswordHasher;
import com.simonmovilidad.fleet.domain.port.PushNotifier;
import com.simonmovilidad.fleet.domain.port.PushTokenRepository;
import com.simonmovilidad.fleet.domain.port.RealtimePublisher;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import com.simonmovilidad.fleet.domain.port.TokenService;
import com.simonmovilidad.fleet.domain.port.UserRepository;
import com.simonmovilidad.fleet.domain.service.AlertPolicy;
import com.simonmovilidad.fleet.domain.service.FuelAutonomyCalculator;
import com.simonmovilidad.fleet.infrastructure.push.ExpoPushNotifier;
import com.simonmovilidad.fleet.infrastructure.realtime.FleetWebSocketHandler;
import com.simonmovilidad.fleet.infrastructure.security.JwtTokenService;
import com.simonmovilidad.fleet.infrastructure.security.Pbkdf2PasswordHasher;
import com.simonmovilidad.fleet.infrastructure.simulator.FleetSimulator;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Composition root: the ONLY place where the domain/application objects are wired to their adapters.
 * Domain and application classes stay free of Spring stereotypes (they are plain constructors).
 */
@Configuration
public class AppConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    // ---- domain services
    @Bean
    FuelAutonomyCalculator fuelAutonomyCalculator(
            @Value("${fleet.fuel.min-samples:3}") int minSamples,
            @Value("${fleet.fuel.min-span-seconds:60}") long minSpanSeconds,
            @Value("${fleet.fuel.refuel-jump-percent:2.0}") double refuelJump) {
        return new FuelAutonomyCalculator(minSamples, Duration.ofSeconds(minSpanSeconds), refuelJump, 0.1);
    }

    @Bean
    AlertPolicy alertPolicy(
            @Value("${fleet.alerts.autonomy-threshold-hours:1.0}") double threshold,
            @Value("${fleet.alerts.critical-autonomy-hours:0.25}") double critical,
            @Value("${fleet.alerts.temperature-threshold-c:105}") double temperature,
            @Value("${fleet.alerts.cooldown-minutes:10}") long cooldownMinutes) {
        return new AlertPolicy(threshold, critical, temperature, Duration.ofMinutes(cooldownMinutes));
    }

    // ---- infrastructure adapters not discovered by component scan
    @Bean
    PasswordHasher passwordHasher(@Value("${fleet.security.pbkdf2-iterations:120000}") int iterations) {
        return new Pbkdf2PasswordHasher(iterations);
    }

    @Bean
    TokenService tokenService(
            @Value("${fleet.security.jwt-secret}") String secret,
            @Value("${fleet.security.issuer:simon-fleet}") String issuer,
            @Value("${fleet.security.access-ttl-minutes:15}") long accessMinutes,
            @Value("${fleet.security.refresh-ttl-days:7}") long refreshDays,
            Clock clock, ObjectMapper mapper) {
        return new JwtTokenService(secret, issuer, Duration.ofMinutes(accessMinutes), Duration.ofDays(refreshDays),
                clock, mapper);
    }

    @Bean
    PushNotifier pushNotifier(@Value("${fleet.push.url:https://exp.host/--/api/v2/push/send}") String url,
                              @Value("${fleet.push.enabled:true}") boolean enabled) {
        return new ExpoPushNotifier(url, enabled);
    }

    @Bean
    FleetWebSocketHandler fleetWebSocketHandler(FleetPresenter presenter, ObjectMapper mapper) {
        return new FleetWebSocketHandler(presenter, mapper);
    }

    // ---- application layer
    @Bean
    FleetPresenter fleetPresenter(AlertPolicy policy) {
        return new FleetPresenter(policy);
    }

    @Bean
    VehicleSnapshotService vehicleSnapshotService(TelemetryRepository telemetry, FuelAutonomyCalculator calculator,
                                                  @Value("${fleet.fuel.window-minutes:15}") long windowMinutes) {
        return new VehicleSnapshotService(telemetry, calculator, Duration.ofMinutes(windowMinutes));
    }

    @Bean
    IngestTelemetryUseCase ingestTelemetryUseCase(DeviceRepository devices, TelemetryRepository telemetry,
                                                  AlertRepository alerts, PushTokenRepository pushTokens,
                                                  VehicleSnapshotService snapshots, AlertPolicy policy,
                                                  RealtimePublisher realtime, PushNotifier push, Clock clock) {
        return new IngestTelemetryUseCase(devices, telemetry, alerts, pushTokens, snapshots, policy, realtime, push, clock);
    }

    @Bean
    FleetQueries fleetQueries(DeviceRepository devices, TelemetryRepository telemetry, AlertRepository alerts,
                              PushTokenRepository pushTokens, VehicleSnapshotService snapshots,
                              FleetPresenter presenter, Clock clock) {
        return new FleetQueries(devices, telemetry, alerts, pushTokens, snapshots, presenter, clock);
    }

    @Bean
    AuthUseCase authUseCase(UserRepository users, PasswordHasher hasher, TokenService tokens) {
        return new AuthUseCase(users, hasher, tokens);
    }

    @Bean
    @ConditionalOnProperty(name = "fleet.simulator.enabled", havingValue = "true")
    FleetSimulator fleetSimulator(DeviceRepository devices, IngestTelemetryUseCase ingest, Clock clock,
                                  @Value("${fleet.simulator.interval-ms:2000}") long intervalMs) {
        return new FleetSimulator(devices, ingest, clock, intervalMs / 1000.0);
    }
}
