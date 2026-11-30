package com.simonmovilidad.fleet.presentation.security;

import com.simonmovilidad.fleet.domain.model.Role;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks an endpoint as protected. With no roles listed any authenticated user is accepted.
 * Endpoints without this annotation are public.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD, ElementType.TYPE})
public @interface RequireRoles {
    Role[] value() default {};
}
