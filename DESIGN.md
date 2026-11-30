# DESIGN

Notas sobre cómo armé el sistema de monitoreo de flota y por qué tomé cada decisión. Al final dejo los compromisos que acepté y lo que mejoraría con más tiempo.

## Stack

- **Backend:** Java 17 + Spring Boot 3.3 (REST y WebSocket), JPA, H2 por defecto y PostgreSQL opcional.
- **Web:** React + TypeScript + Vite, MapLibre para el mapa y Recharts para los gráficos.
- **Móvil:** React Native con Expo (SDK 58), también en TypeScript.

La prueba sugería Go o C#, pero dejaba usar otro lenguaje donde uno se sienta fuerte. Elegí Spring Boot porque es el stack que mejor domino y porque con inyección de dependencias real es cómodo mostrar una arquitectura limpia. El requisito del JWT manual se cumple igual, ya que no depende del lenguaje (ver más abajo).

## Arquitectura

Usé Clean Architecture. La regla es simple: las dependencias solo apuntan hacia adentro, y el dominio no sabe nada de Spring, JPA ni HTTP.

```
presentation    controladores REST, DTOs, filtro de autenticación
infrastructure  adaptadores JPA, JWT, hash de contraseñas, WebSocket, push, simulador, configuración
application     casos de uso (ingesta, consultas, autenticación) y FleetPresenter
domain          modelos, reglas puras (combustible, alertas, enmascarado) y puertos (interfaces)
```

En carpetas, bajo `backend/src/main/java/com/simonmovilidad/fleet`: `domain/`, `application/`, `infrastructure/` y `presentation/`.

Cómo se nota SOLID en el código:

- **Una sola responsabilidad:** `FuelAutonomyCalculator` solo estima consumo, `AlertPolicy` solo decide cuándo alertar, `FleetPresenter` solo decide qué ve cada rol y `JwtTokenService` solo firma y valida tokens.
- **Abierto/cerrado:** agregar un tipo de alerta es una regla nueva en `AlertPolicy` más un valor en `AlertType`. Agregar otro canal de notificación es otra implementación de `PushNotifier`. Los casos de uso no se tocan.
- **Inversión de dependencias:** los casos de uso dependen de puertos (`TelemetryRepository`, `TokenService`, `RealtimePublisher`...) y solo `AppConfig` conoce las implementaciones concretas. Ahí está el único lugar donde se arma todo.
- **Interfaces pequeñas:** los puertos son chicos y específicos en vez de un servicio gigante.

El front y el móvil siguen la misma idea: `domain` (tipos), `application` (reducers puros, hooks y puertos), `infrastructure` (fetch, WebSocket, almacenamiento) y `presentation` (componentes).

Una concesión: los casos de uso llevan `@Transactional` de Spring. Es una pequeña fuga del framework hacia la capa de aplicación, pero a cambio me ahorro una abstracción de transacciones que no aportaba nada aquí.

## Flujo de datos

Un dispositivo (o el simulador) manda telemetría a `POST /api/telemetry` o a `/api/telemetry/batch`. Los dos pasan por el mismo caso de uso, `IngestTelemetryUseCase`:

1. Valida la lectura (el constructor de `TelemetryReading` verifica rangos).
2. Guarda las lecturas.
3. Calcula la predicción de combustible con la ventana reciente.
4. Pregunta a `AlertPolicy` si hay que alertar (con un enfriamiento para no repetir alertas).
5. Publica el estado por WebSocket y, si hubo alerta, manda un push a los admins.

El simulador usa exactamente este camino, así que ejercita lo mismo que un dispositivo real. El endpoint por lotes existe para gateways que estuvieron sin red: se guardan todas las muestras, pero la predicción y las alertas se evalúan una sola vez por dispositivo con su estado más reciente, para no generar una avalancha de alertas viejas.

## Autenticación (JWT hecho a mano)

`JwtTokenService` implementa HS256 con `javax.crypto.Mac` y `Base64URL` del JDK. No uso librería JWT ni Spring Security. Al validar, en este orden:

1. Que tenga tres partes y un tamaño razonable.
2. Que el `alg` del header sea exactamente `HS256` (así se rechaza `alg:none`).
3. Que la firma coincida, comparada en tiempo constante con `MessageDigest.isEqual`.
4. Que el emisor sea el esperado.
5. Que no haya expirado (el reloj se inyecta, por eso es fácil de probar).
6. Que el tipo sea `access` o `refresh`, de modo que un refresh token nunca sirva como access token.

Además:

- Las contraseñas se guardan con PBKDF2-HMAC-SHA256 (120 000 iteraciones, sal aleatoria de 16 bytes), todo con el JDK.
- Si el usuario no existe, el login igual calcula un hash contra uno señuelo, para que el tiempo de respuesta no delate qué usuarios son válidos.
- El access token dura 15 minutos y el refresh 7 días. El cliente renueva solo, y si varias peticiones coinciden con el token vencido hace un único refresh.
- La autorización por rol es declarativa con `@RequireRoles`, y los casos de uso vuelven a comprobar el rol por si alguien mueve un endpoint.
- En el WebSocket el token viaja en `?token=`, porque el navegador no deja mandar cabeceras en el upgrade. Se valida en el handshake.

Hay tres roles: `ADMIN` (IDs reales y alertas), `USER` (IDs enmascarados, sin predicciones) y `DEVICE` (solo puede enviar telemetría).

Jackson sí lo uso, pero solo para parsear el JSON del payload una vez que la firma ya se verificó. La firma, la expiración y los claims los valido yo. Escribir un parser JSON propio solo agregaba riesgo.

## Alertas predictivas de combustible

La lógica está en `FuelAutonomyCalculator`, que es dominio puro (sin I/O ni reloj):

1. Toma las lecturas de la ventana reciente (15 minutos). La ventana se ancla a la última lectura y no a la hora actual, para que un vehículo desconectado conserve su último pronóstico.
2. Descarta todo lo anterior al último reabastecimiento (un salto de combustible de más de 2 puntos), para que el tanqueo no contamine la tendencia.
3. Exige al menos 3 muestras y 60 segundos de historial. Si no, no predice: prefiero mostrar "calculando" a un número inventado.
4. Ajusta una regresión lineal por mínimos cuadrados (tiempo contra porcentaje). La pendiente negativa es el consumo en % por hora.
5. Autonomía = combustible actual / consumo.
6. Si el consumo estimado es casi cero o negativo (vehículo detenido, tanqueando, ruido) no hay predicción, en vez de una autonomía infinita.

`AlertPolicy` dispara la alerta cuando la autonomía baja de 1 hora (crítica por debajo de 15 minutos) y también una de temperatura a partir de 105 °C. Hay un enfriamiento de 10 minutos por dispositivo y tipo.

Elegí regresión en vez de calcular (último − anterior) / Δt porque aprovecha toda la ventana y aguanta el ruido del sensor. El costo es que necesita un mínimo de historial antes de predecir.

## Privacidad

El enmascarado es `DEV-A1B2-XC54` → `DEV-****-XC54` (`DeviceIdMasker`). Lo importante es dónde se aplica: en un solo lugar, `FleetPresenter`, y lo usan tanto REST como WebSocket, así que los dos canales no se pueden contradecir.

Lo mismo con lo predictivo. Para un `USER`, los campos de autonomía, consumo y alerta ni siquiera se serializan, y los eventos de alerta no se mandan por el socket. El filtrado ocurre en el servidor, no en la interfaz.

Otros detalles: las URLs usan una referencia opaca (`ref`) en vez del ID real, y la caché offline del cliente se guarda por usuario y se borra al cerrar sesión, para que los datos de un admin no los lea otra cuenta en el mismo equipo.

## Offline y resiliencia

En la web:

- **localStorage** guarda el último estado de la flota y las alertas. Es síncrono, así que al abrir la app se pinta al instante.
- **IndexedDB** guarda las series históricas de los gráficos, que son más grandes.
- **Service Worker** (solo en el build de producción) cachea el app shell y los mosaicos del mapa ya vistos.
- Al arrancar se pinta la caché (marcada como datos guardados) y en paralelo se pide el estado fresco. La caché nunca pisa datos más nuevos que ya estén en pantalla.
- El WebSocket reconecta con backoff exponencial y jitter (1 s hasta 30 s), manda un heartbeat para detectar conexiones muertas y reacciona de inmediato a los eventos `online`/`offline` del navegador. Al reconectar vuelve a pedir el estado completo para cubrir lo que se perdió.
- La interfaz es honesta: muestra un aviso de "sin conexión" con la hora de los datos y marca los gráficos como "Guardado". Nunca presenta un dato viejo como si fuera en vivo.
- Si el refresh del token falla por falta de red no se cierra la sesión; solo se cierra ante un 401 definitivo del servidor.

En el móvil es la misma estrategia con AsyncStorage y NetInfo, más una cola de acciones offline: si reconoces una alerta sin red, se aplica al instante y se reenvía en orden cuando vuelve la conexión. Los errores de red se reintentan y los rechazos definitivos del servidor (404, 403) se descartan.

En el backend: ingesta por lotes, reloj de predicción anclado a los datos, retención de 7 días con limpieza programada, y push asíncrono y tolerante a fallos para que una caída del servicio de notificaciones no rompa la ingesta.

## Persistencia

Por defecto uso H2 en archivo, en modo de compatibilidad con PostgreSQL, para que todo arranque sin instalar nada. Con el perfil `postgres` (y el `docker-compose.yml`) se usa PostgreSQL. Las entidades JPA son clases separadas del modelo de dominio y se mapean en los adaptadores, así que las anotaciones de persistencia no contaminan el dominio. Hay índices en `(device_id, ts)` para las consultas calientes (última lectura y ventana de predicción).

## Tests

- **Backend (45):** el cálculo de combustible (quemado lineal, alerta bajo 1 h, vehículo sano, pocas muestras, estable o creciente, reabastecimiento, orden de entrada), el JWT (round trip, payload alterado, otra clave, expirado, `alg:none`, refresh usado como access, basura), el hash de contraseñas, las reglas de alertas, el enmascarado y la validación de lecturas. Más una prueba de integración por HTTP que verifica 401/403, que el admin ve el ID real y el usuario el enmascarado, y que una ingesta por lote dispara la alerta.
- **Web (33):** el reducer del estado en vivo, las series de los gráficos, el formateo, la caché offline (incluido el aislamiento entre usuarios y un almacenamiento roto), el manejo de sesión y el backoff.
- **Móvil (25):** lo mismo en lógica de estado más la cola offline.

Los tests de dominio no levantan Spring, así que corren en milisegundos. Solo la prueba de integración arranca el contexto.

## Compromisos que acepté

- **Tokens en `localStorage`:** me permite abrir la app sin red, pero queda expuesto ante XSS. Lo mitigo con un access token corto (15 min). En producción evaluaría un BFF con cookies `HttpOnly`.
- **`ddl-auto: update` en lugar de migraciones:** por rapidez. Lo correcto sería Flyway.
- **Broadcast de WebSocket en una sola instancia:** para escalar habría que publicar los eventos en un broker (Redis, Kafka) y que cada instancia los reparta.
- **Una consulta por vehículo en el snapshot de la flota:** está bien para decenas de vehículos; para miles haría una consulta agregada.
- **Mapa con mosaicos de OpenStreetMap:** no piden clave y cualquiera puede correr el proyecto. Para tráfico real usaría un proveedor propio.
- **Lógica pura duplicada entre web y móvil:** `fleetState`, `chartSeries` y `format` son idénticos en ambos. Un paquete compartido con workspaces era demasiado tooling para esta entrega.
- **Simulador incluido:** deja ver el sistema vivo sin hardware. Se apaga con `FLEET_SIMULATOR=false`.

## Con más tiempo

1. Limitar intentos de login (rate limit y bloqueo progresivo) y rotar los refresh tokens con lista de revocación.
2. Migraciones con Flyway y métricas para Prometheus.
3. Redis Pub/Sub para escalar los WebSockets.
4. Geocercas y umbrales configurables por vehículo.
5. Tests E2E del front con Playwright y pruebas de carga de la ingesta.
6. Un paquete compartido para la lógica común entre web y móvil.
