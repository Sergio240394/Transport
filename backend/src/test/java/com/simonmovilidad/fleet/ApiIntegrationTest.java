package com.simonmovilidad.fleet;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** End-to-end through the HTTP layer: auth, RBAC, ingestion, prediction, masking. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:fleet-it;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "fleet.simulator.enabled=false",
        "fleet.push.enabled=false",
        "fleet.security.pbkdf2-iterations=1000"
})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ApiIntegrationTest {

    private static final String DEVICE = "DEV-ZZ99-TEST";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    String admin;
    String operator;
    String gateway;

    @BeforeAll
    void setUp() throws Exception {
        admin = login("admin", "admin123");
        operator = login("operator", "operator123");
        gateway = login("gateway", "gateway123");

        // 4 samples over 3 minutes burning ~720 %/h from 30% -> autonomy of a few minutes => predictive alert
        List<Map<String, Object>> batch = new ArrayList<>();
        Instant start = Instant.now().minusSeconds(180);
        for (int i = 0; i < 4; i++) {
            batch.add(Map.of("deviceId", DEVICE, "timestamp", start.plusSeconds(i * 60L).toString(),
                    "latitude", 4.65, "longitude", -74.08, "speedKmh", 42.0,
                    "fuelPercent", 30.0 - i * 6.0, "temperatureC", 88.0));
        }
        mvc.perform(post("/api/telemetry/batch").header("Authorization", "Bearer " + gateway)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(batch)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.accepted").value(4))
                .andExpect(jsonPath("$.alertsRaised").value(1));
    }

    private String login(String user, String pass) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + pass + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(body);
        return node.get("accessToken").asText();
    }

    @Test
    void loginWithWrongPasswordIs401() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"nope\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void protectedEndpointWithoutTokenIs401() throws Exception {
        mvc.perform(get("/api/fleet")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/fleet").header("Authorization", "Bearer garbage")).andExpect(status().isUnauthorized());
    }

    @Test
    void adminSeesRealIdAndPredictiveData() throws Exception {
        mvc.perform(get("/api/fleet").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(DEVICE)))
                .andExpect(jsonPath("$[?(@.deviceId=='" + DEVICE + "')].fuelAlert").value(true));
    }

    @Test
    void regularUserGetsMaskedIdAndNoPredictions() throws Exception {
        mvc.perform(get("/api/fleet").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString(DEVICE))))
                .andExpect(jsonPath("$[?(@.deviceId=='DEV-****-TEST')]", hasSize(1)))
                .andExpect(jsonPath("$[0].autonomyHours").doesNotExist())
                .andExpect(jsonPath("$[0].fuelAlert").value(false));
    }

    @Test
    void alertsAreAdminOnly() throws Exception {
        mvc.perform(get("/api/alerts").header("Authorization", "Bearer " + operator)).andExpect(status().isForbidden());
        mvc.perform(get("/api/alerts").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("FUEL_AUTONOMY_LOW"))
                .andExpect(jsonPath("$[0].deviceId").value(DEVICE));
    }

    @Test
    void onlyDevicesAndAdminsMayIngest() throws Exception {
        String sample = "{\"deviceId\":\"DEV-OTHR-0001\",\"latitude\":4.6,\"longitude\":-74,\"speedKmh\":10,"
                + "\"fuelPercent\":20,\"temperatureC\":80}";
        mvc.perform(post("/api/telemetry").header("Authorization", "Bearer " + operator)
                .contentType(MediaType.APPLICATION_JSON).content(sample)).andExpect(status().isForbidden());
        mvc.perform(post("/api/telemetry").header("Authorization", "Bearer " + gateway)
                .contentType(MediaType.APPLICATION_JSON).content(sample)).andExpect(status().isAccepted());
    }

    @Test
    void invalidTelemetryIs400() throws Exception {
        mvc.perform(post("/api/telemetry").header("Authorization", "Bearer " + gateway)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"DEV-ZZ99-TEST\",\"latitude\":4.6,\"longitude\":-74,\"speedKmh\":10,"
                                + "\"fuelPercent\":150,\"temperatureC\":80}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void historyUsesOpaqueRefAndMasksNothingSensitive() throws Exception {
        String fleet = mvc.perform(get("/api/fleet").header("Authorization", "Bearer " + operator))
                .andReturn().getResponse().getContentAsString();
        String ref = json.readTree(fleet).get(0).get("ref").asText();
        mvc.perform(get("/api/fleet/" + ref + "/history?minutes=30").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fuelPercent").exists());
        mvc.perform(get("/api/fleet/unknown/history").header("Authorization", "Bearer " + operator))
                .andExpect(status().isNotFound());
    }
}
