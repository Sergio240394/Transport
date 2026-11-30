package com.simonmovilidad.fleet.infrastructure.push;

import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.port.PushNotifier;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;

/**
 * Sends alert pushes through the Expo Push service (the mobile app is React Native / Expo).
 * Runs asynchronously and swallows failures: a push outage must never break telemetry ingestion.
 */
public class ExpoPushNotifier implements PushNotifier {

    private static final Logger log = LoggerFactory.getLogger(ExpoPushNotifier.class);

    private final RestClient client;
    private final boolean enabled;

    public ExpoPushNotifier(String url, boolean enabled) {
        this.client = RestClient.create(url);
        this.enabled = enabled;
    }

    @Override
    public void notifyAlert(Alert alert, Device device, List<String> tokens) {
        if (!enabled) return;
        List<Map<String, Object>> messages = tokens.stream()
                .filter(t -> t.startsWith("ExponentPushToken") || t.startsWith("ExpoPushToken"))
                .<Map<String, Object>>map(t -> Map.of(
                        "to", t,
                        "title", (alert.severity() == com.simonmovilidad.fleet.domain.model.Severity.CRITICAL
                                ? "CRÍTICA" : "ADVERTENCIA") + " - " + device.name(),
                        "body", alert.message(),
                        "sound", "default",
                        "priority", "high",
                        "data", Map.of("alertId", alert.id().toString(), "ref", device.ref())))
                .toList();
        if (messages.isEmpty()) return;
        CompletableFuture.runAsync(() -> {
            try {
                client.post().body(messages).retrieve().toBodilessEntity();
            } catch (RuntimeException e) {
                log.warn("push delivery failed: {}", e.getMessage());
            }
        });
    }
}
