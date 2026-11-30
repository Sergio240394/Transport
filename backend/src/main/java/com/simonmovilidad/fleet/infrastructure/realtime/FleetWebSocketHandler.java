package com.simonmovilidad.fleet.infrastructure.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.simonmovilidad.fleet.application.view.FleetPresenter;
import com.simonmovilidad.fleet.domain.model.Alert;
import com.simonmovilidad.fleet.domain.model.AuthPrincipal;
import com.simonmovilidad.fleet.domain.model.Device;
import com.simonmovilidad.fleet.domain.model.Role;
import com.simonmovilidad.fleet.domain.model.VehicleSnapshot;
import com.simonmovilidad.fleet.domain.port.RealtimePublisher;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Real-time channel. Implements the {@link RealtimePublisher} port.
 *
 * <p>Every payload is built PER SESSION through {@link FleetPresenter}: an admin socket receives real
 * ids, predictions and alert frames; a regular user socket receives masked ids and never receives alert
 * frames at all (filtering happens server-side, not in the UI).
 */
public class FleetWebSocketHandler extends TextWebSocketHandler implements RealtimePublisher {

    public static final String PRINCIPAL_ATTR = "principal";
    private static final Logger log = LoggerFactory.getLogger(FleetWebSocketHandler.class);

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    private final FleetPresenter presenter;
    private final ObjectMapper json;

    public FleetWebSocketHandler(FleetPresenter presenter, ObjectMapper json) {
        this.presenter = presenter;
        this.json = json;
    }

    private record Client(WebSocketSession session, AuthPrincipal principal) {
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession raw) throws Exception {
        AuthPrincipal principal = (AuthPrincipal) raw.getAttributes().get(PRINCIPAL_ATTR);
        WebSocketSession safe = new ConcurrentWebSocketSessionDecorator(raw, 2_000, 256 * 1024);
        clients.put(raw.getId(), new Client(safe, principal));
        send(clients.get(raw.getId()), Map.of("type", "hello", "role", principal.role(), "user", principal.username()));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        // Application-level heartbeat used by the clients to detect half-open connections.
        if ("ping".equals(message.getPayload())) {
            Client c = clients.get(session.getId());
            if (c != null) send(c, Map.of("type", "pong"));
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        clients.remove(session.getId());
    }

    @Override
    public void publishTelemetry(VehicleSnapshot snapshot) {
        clients.values().forEach(c -> send(c, Map.of("type", "vehicle", "data", presenter.vehicle(snapshot, c.principal().role()))));
    }

    @Override
    public void publishAlert(Alert alert, Device device) {
        clients.values().stream()
                .filter(c -> c.principal().role() == Role.ADMIN)
                .forEach(c -> send(c, Map.of("type", "alert", "data", presenter.alert(alert, device))));
    }

    public int connectedClients() {
        return clients.size();
    }

    private void send(Client client, Object payload) {
        try {
            client.session().sendMessage(new TextMessage(json.writeValueAsString(payload)));
        } catch (IOException | RuntimeException e) {
            log.debug("dropping websocket client {}: {}", client.session().getId(), e.toString());
            clients.remove(client.session().getId());
            try {
                client.session().close(CloseStatus.SESSION_NOT_RELIABLE);
            } catch (IOException ignored) {
                // already closed
            }
        }
    }
}
