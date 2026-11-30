# SETUP

Guía para correr todo en local. El orden es backend, luego web y, si quieres, el móvil.

## Requisitos

- **JDK 17 o superior.** El wrapper `mvnw` descarga Maven solo, no hace falta instalarlo.
- **Node.js 18 o superior** para la web. Para el móvil necesitas **Node 22 o superior** (Expo SDK 58 lo exige).
- Docker, solo si quieres usar PostgreSQL en vez de H2.
- La app **Expo Go** en el teléfono, solo si quieres probar el móvil.

Puertos que usa: 8080 (API y WebSocket), 5173 (web) y 8081 (Expo).

## 1. Backend

```bash
cd backend
./mvnw spring-boot:run        # en Windows: .\mvnw.cmd spring-boot:run
```

Cuando arranque, `http://localhost:8080/api/health` debe responder `{"status":"UP"}`.

En el primer arranque se crea la base H2 en `backend/data/`, se siembran los usuarios demo y se enciende el simulador, que mueve 6 vehículos por Bogotá y manda telemetría cada 2 segundos.

### Usuarios demo

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin` | `admin123` | Administrador: ve IDs reales, autonomía y alertas |
| `operator` | `operator123` | Operador: IDs enmascarados, sin alertas |
| `gateway` | `gateway123` | Dispositivo: solo puede enviar telemetría |

### Qué esperar con el simulador

Truck 05 arranca con menos de 1 hora de autonomía, así que su alerta sale más o menos al minuto de arrancar (el modelo necesita 60 s de historial para predecir). Van 06 cruza el umbral a los 2 minutos aprox. Truck 03 se sobrecalienta cada cierto tiempo y dispara la alerta de temperatura.

### Variables de entorno (opcionales)

- `FLEET_JWT_SECRET`: clave para firmar los tokens (mínimo 32 caracteres). Cámbiala en producción.
- `FLEET_SIMULATOR=false`: apaga el simulador y deja solo datos reales.
- `FLEET_CORS_ORIGINS`: orígenes permitidos, por defecto `*`.
- `H2_CONSOLE=false`: apaga la consola web de H2 (déjala apagada en producción).

### Mandar telemetría a mano

```bash
TOKEN=$(curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"gateway","password":"gateway123"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')

curl -X POST localhost:8080/api/telemetry -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"deviceId":"DEV-TEST-0001","latitude":4.65,"longitude":-74.08,"speedKmh":38,"fuelPercent":42.5,"temperatureC":90}'
```

También hay un atajo en `scripts/send-telemetry.sh`. Para dispositivos que estuvieron sin red existe `POST /api/telemetry/batch`, que recibe un arreglo de lecturas (el `timestamp` en ISO-8601 es opcional).

### Tests

```bash
cd backend
./mvnw test
```

Son 45 tests entre dominio, JWT, hash de contraseñas y una prueba de integración por HTTP.

## 2. Base de datos

Por defecto es H2 en archivo (`backend/data/fleet.mv.db`), en modo compatible con PostgreSQL. Para ver o consultar los datos con el backend corriendo, entra a `http://localhost:8080/h2-console` con:

- Driver: `org.h2.Driver`
- JDBC URL: `jdbc:h2:file:./data/fleet;MODE=PostgreSQL;DB_CLOSE_ON_EXIT=FALSE`
- Usuario: `sa`, contraseña vacía.

La URL debe ir exactamente así. Las tablas son `app_users`, `devices`, `telemetry_readings`, `alerts` y `push_tokens`. Un par de consultas para empezar:

```sql
SELECT id, name FROM devices;
SELECT created_at, severity, device_id, message FROM alerts ORDER BY created_at DESC;
```

Ojo: H2 en modo archivo solo acepta un proceso a la vez, así que DBeaver o IntelliJ no pueden abrir el archivo mientras el backend corre. Para eso usa la consola web o PostgreSQL.

Para PostgreSQL:

```bash
docker compose up -d db
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=postgres
```

Conexión: `localhost:5432`, base `fleet`, usuario `fleet`, contraseña `fleet` (se pueden cambiar con `DB_URL`, `DB_USER` y `DB_PASSWORD`). Para empezar de cero con H2, detén el backend y borra `backend/data/`.

## 3. Web

```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173` y entra con `admin` / `admin123` (o `operator` / `operator123`). Por defecto apunta a `http://localhost:8080`; si tu backend está en otro lado, crea `frontend/.env` con `VITE_API_URL=http://mi-host:8080`.

Otros comandos: `npm test` (33 tests), `npm run typecheck` y `npm run build`.

### Probar el modo offline

1. Con la sesión abierta y datos entrando, abre DevTools, ve a Network y cambia "No throttling" por "Offline".
2. La cabecera pasa a "Sin conexión", aparece el aviso amarillo y los gráficos se marcan como "Guardado".
3. Si recargas la página estando offline, la app vuelve a pintar el último estado desde localStorage e IndexedDB.
4. Al volver a "No throttling" reconecta sola y se pone al día.

El Service Worker (caché del app shell y de los mosaicos del mapa) solo se registra en el build de producción: `npm run build && npm run preview` y abre `http://localhost:4173`. En desarrollo la caché de datos funciona igual.

### Probar los permisos por rol

Con `admin` ves los IDs reales, la autonomía de cada vehículo, la pestaña de alertas y la línea de umbral en la gráfica de combustible. Con `operator` los IDs salen como `DEV-****-XXXX`, no hay autonomía y la pestaña de alertas aparece bloqueada (el servidor tampoco le manda esos datos).

## 4. Móvil (opcional)

```bash
cd mobile
npm install --legacy-peer-deps
npx expo start
```

El teléfono y el PC deben estar en la misma red Wi-Fi. Abre Expo Go y escanea el QR (o usa "Enter URL manually" con la dirección `exp://<ip-del-pc>:8081`). La app detecta sola la IP del PC para llegar al backend en el puerto 8080. Si necesitas fijar otra URL:

```powershell
$env:EXPO_PUBLIC_API_URL="http://192.168.1.50:8080"; npx expo start
```

El proyecto usa Expo SDK 58, así que la versión de Expo Go debe ser compatible. En el emulador de Android el backend se alcanza en `http://10.0.2.2:8080`, que es el valor por defecto cuando no detecta host.

Cosas a tener en cuenta:

- Expo Go 58 exige que la sesión de Expo del teléfono coincida con la del CLI. Si te dice que no estás logueado en el CLI, ejecuta `npx expo login` en tu PC o cierra sesión en Expo Go.
- En Windows, si PowerShell bloquea los scripts, usa `npx.cmd` o corre `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- Permite Node.js (puerto 8081) y Java (puerto 8080) en el Firewall de Windows para redes privadas, o el teléfono no llegará.
- Las notificaciones push remotas necesitan un teléfono físico y sesión de admin. Desde el SDK 53 no funcionan en Expo Go para Android, así que ahí la app muestra una notificación local cuando llega una alerta por el WebSocket. Para push remotas reales haría falta un development build.

Para probar el offline en el móvil: entra como admin, activa el modo avión y atiende una alerta. Queda marcada al instante y se reenvía sola al volver la conexión. Los tests del móvil se corren con `npm test`.

## Problemas comunes

- **Puerto 8080 ocupado:** cierra la otra instancia, o arranca con `SERVER_PORT=8081` y ajusta `VITE_API_URL`.
- **La web dice "No se pudo conectar con el servidor":** el backend está apagado o `VITE_API_URL` apunta mal.
- **Autonomía en "calculando":** es normal el primer minuto; el modelo necesita historial.
- **El mapa sale en blanco:** los mosaicos vienen de OpenStreetMap, así que necesita internet (en el build de producción los ya vistos quedan en caché).
- **`mvnw: Permission denied` en Linux o Mac:** `chmod +x backend/mvnw`.

## Estructura

```
backend/    Spring Boot (domain / application / infrastructure / presentation)
frontend/   React + TypeScript + Vite
mobile/     React Native (Expo)
scripts/    send-telemetry.sh
DESIGN.md   decisiones de diseño y compromisos
SETUP.md    esta guía
docker-compose.yml   PostgreSQL opcional
```
