package com.simonmovilidad.fleet.domain.port;

import java.util.List;

public interface PushTokenRepository {
    void save(String token, String username);

    List<String> findAllTokens();
}
