package com.simonmovilidad.fleet.infrastructure.config;

import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.User;
import com.simonmovilidad.fleet.domain.port.PasswordHasher;
import com.simonmovilidad.fleet.domain.port.TelemetryRepository;
import com.simonmovilidad.fleet.domain.port.UserRepository;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Seeds demo users on an empty database and purges old telemetry (retention). */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository users;
    private final TelemetryRepository telemetry;
    private final PasswordHasher hasher;
    private final Clock clock;
    private final long retentionDays;

    public DataSeeder(UserRepository users, TelemetryRepository telemetry, PasswordHasher hasher, Clock clock,
                      @Value("${fleet.retention-days:7}") long retentionDays) {
        this.users = users;
        this.telemetry = telemetry;
        this.hasher = hasher;
        this.clock = clock;
        this.retentionDays = retentionDays;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (users.count() > 0) return;
        users.save(new User("admin", "Fleet Admin", hasher.hash("admin123"), Role.ADMIN));
        users.save(new User("operator", "Fleet Operator", hasher.hash("operator123"), Role.USER));
        users.save(new User("gateway", "IoT Gateway", hasher.hash("gateway123"), Role.DEVICE));
        log.info("Seeded demo users: admin/admin123, operator/operator123, gateway/gateway123");
    }

    @Scheduled(fixedDelay = 3_600_000, initialDelay = 60_000)
    public void purgeOldTelemetry() {
        long removed = telemetry.deleteOlderThan(clock.instant().minus(Duration.ofDays(retentionDays)));
        if (removed > 0) log.info("Retention: removed {} telemetry rows", removed);
    }
}
