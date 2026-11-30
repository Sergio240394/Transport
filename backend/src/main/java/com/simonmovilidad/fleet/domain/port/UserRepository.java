package com.simonmovilidad.fleet.domain.port;

import com.simonmovilidad.fleet.domain.model.User;
import java.util.Optional;

public interface UserRepository {
    Optional<User> findByUsername(String username);

    void save(User user);

    long count();
}
