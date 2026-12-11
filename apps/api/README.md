# @kaibil/api

API de una instancia: NestJS 12 sobre Fastify, Drizzle y PostgreSQL.

```bash
pnpm db:up                                   # PostgreSQL local (puerto 5433)
cp apps/api/.env.example apps/api/.env       # y cambia los secretos
pnpm --filter @kaibil/api dev                # http://localhost:4000 (aplica migraciones al arrancar)
pnpm --filter @kaibil/api test               # pruebas de punta a punta contra una base desechable
pnpm --filter @kaibil/api build && node apps/api/dist/main.js
```

## Convenciones

- Validación con los esquemas de `@kaibil/contracts`. Errores con forma `{ error: { code, message, fields? } }`.
- Toda ruta requiere sesión salvo `@Public()`; `@Roles(...)` revisa el rol activo.
- Inyección con `@Inject(...)` explícito: funciona con tsx, esbuild y vitest sin metadata de decoradores.
- Cambios sensibles en transacción con su registro en `audit_log`. Si algo debe quedar guardado aunque la respuesta sea error
  (intentos fallidos, cierre de sesiones por token robado), la transacción devuelve un resultado y el error se lanza después.

## Seguridad

- Contraseñas con Argon2id. Mismo tiempo de respuesta exista o no la cuenta.
- Token de acceso (JWT, 15 min) y refresh (30 días, rotación) en cookies httpOnly + SameSite=Lax. El refresh se guarda como hash.
  Reusar un refresh ya rotado cierra todas las sesiones de la cuenta.
- Cada petición revisa que la sesión siga viva: cerrar sesión, desactivar una cuenta o quitar un rol tiene efecto inmediato.
- Bloqueo de 15 min tras 5 contraseñas incorrectas. Códigos de 6 dígitos con 10 min de vigencia, 5 intentos y reenvío cada 60 s.
- CSRF: además de SameSite, toda petición que modifica datos debe venir de `WEB_ORIGIN`.
- Límite de peticiones por IP en login, códigos, invitaciones y primer arranque.

## Endpoints (módulo 1)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /health` | Público | Estado de la API y la base |
| `GET /instance` | Público | Marca, contacto y módulos (cuotas solo para admin) |
| `POST /instance/setup` | Público, una sola vez | Primer arranque: marca, primer admin, primera sede |
| `PATCH /instance` | Admin | Configuración |
| `POST /auth/login` | Público | Correo o teléfono + contraseña |
| `POST /auth/otp`, `/auth/otp/verify` | Público | Código por WhatsApp |
| `POST /auth/refresh`, `/auth/logout` | Sesión | Renovar o cerrar |
| `GET /auth/me`, `POST /auth/role` | Sesión | Perfil de sesión; cambiar de rol |
| `POST /auth/password/forgot`, `/reset`, `/change` | Público / sesión | Recuperar y cambiar contraseña |
| `GET /users`, `PATCH /users/:id` | Admin | Cuentas, roles de instancia, activar o desactivar |
| `PATCH /me` | Sesión | Nombre, correo, teléfono, preferencias |
| `POST /invites`, `GET /invites`, `DELETE /invites/:code` | Admin; DT para jugadores de su equipo | Invitaciones |
| `GET /invites/:code`, `POST /invites/:code/accept` | Público | Ver y aceptar invitación |
| `GET /audit` | Admin | Bitácora |
| `GET /notifications`, `POST /notifications/read` | Sesión | Avisos |

## Endpoints (módulo 2: sedes, canchas y archivos)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `POST /files?purpose=` | Según tipo (sede, cancha y logo: admin; escudo: admin o DT; foto de usuario e identificación: cualquiera con sesión) | Sube una imagen (multipart, campo `file`, máx. 8 MB) |
| `POST /invites/:code/photo` | Público con invitación de jugador vigente | Foto del jugador antes de tener cuenta |
| `GET /files/:id` | Público; la identificación solo admin y quien la subió | Imagen WEBP |
| `GET /venues`, `GET /venues/:id` | Público (inactivas solo admin) | Sedes con canchas, fotos y enlace a Google Maps |
| `POST /venues`, `PATCH /venues/:id` | Admin | Alta y edición |
| `POST /venues/:id/fields`, `PATCH /fields/:id`, `DELETE /fields/:id` | Admin | Canchas. Con historial no se borran; con partidos por jugar no se desactivan |
| `POST|DELETE|PUT /venues/:id/photos`, `/fields/:id/photos` | Admin | Galería (agregar, quitar, ordenar; la primera es portada) |
| `POST /fields/:id/blocks`, `DELETE /blocks/:id` | Admin | Bloqueo de un día; responde los partidos afectados |
| `GET /venues/:id/blocks?from&to`, `GET /venues/:id/occupancy?date` | Público | Bloqueos y ocupación del día en hora local |

Imágenes: se detecta el formato por el contenido (no por el nombre), se giran según EXIF, se reducen según su uso,
se guardan en WEBP y se borran los metadatos (ubicación GPS, modelo del teléfono).

Almacenamiento: `STORAGE_DRIVER=fs` (por defecto, carpeta `STORAGE_DIR` en un volumen del servidor, se respalda con la base)
o `STORAGE_DRIVER=s3` para Cloudflare R2, Backblaze B2 o AWS S3 (`S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).

## Endpoints (módulo 3: ligas, temporadas y calendario)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /leagues`, `GET /leagues/:id` | Público | Ligas con su temporada abierta e historial |
| `POST /leagues`, `PATCH /leagues/:id` | Admin | Alta y edición (la modalidad no cambia con temporada en juego) |
| `POST /teams`, `GET /teams` | Admin | Equipos (identidad permanente) |
| `POST /seasons` | Admin | Temporada con reglas (`SeasonConfig`) y horarios por día |
| `GET /seasons/:id`, `GET /seasons/:id/rounds` | Público (si la temporada es pública) | Detalle y jornadas con fecha y hora local |
| `PATCH /seasons/:id` | Admin | Antes de publicar, todo; después, solo reglas que se recalculan |
| `POST /seasons/:id/clone` | Admin | Nueva temporada con reglas, horarios y equipos de otra |
| `POST /seasons/:id/teams`, `DELETE /seasons/:id/teams/:id` | Admin | Inscripción con cupos y lista de espera; baja sube al siguiente |
| `GET /seasons/:id/calendar/preview` | Admin | Propuesta: capacidad, jornadas, semanas recorridas |
| `POST /seasons/:id/calendar` | Admin | Genera el borrador (árbitros por rotación sin traslapes) |
| `POST /seasons/:id/publish` | Admin | Publica y avisa a DT, árbitros y administradores |
| `PATCH /matches/:id/schedule` | Admin | Mover o cambiar árbitro con detección de conflictos; publicado exige motivo y avisa |

## Endpoints (módulo 4: equipos y planteles)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /teams/:id` | Público | Equipo, cuerpo técnico, temporadas y plantel vigente |
| `PATCH /teams/:id` | Admin o DT/delegado del equipo | Nombre, siglas, colores, escudo |
| `PUT /teams/:id/staff`, `DELETE /teams/:id/staff/:userId` | Admin | Asignar o quitar DT/delegado (quitar cierra sus sesiones como DT) |
| `GET /season-teams/:id/roster` | Público (fecha de nacimiento y asistencia solo el cuerpo técnico) | Plantel |
| `POST /season-teams/:id/roster` | Admin o DT del equipo | Alta de jugador con cuenta (los nuevos, por invitación) |
| `PATCH /rosters/:id`, `DELETE /rosters/:id` | Admin o DT del equipo | Dorsal, posición, capitán (uno), lesionado; baja |
| `GET /rosters/pending`, `POST /rosters/:id/validate` | Admin | Registros por validar (foto, cuenta y edad de la categoría) |
| `POST /rosters/:id/transfer` | Admin | Transferencia dentro de la misma liga, con motivo y dentro del plazo |
| `GET /players?q=` | Admin, DT | Buscar jugadores con cuenta y sus equipos |
| `GET /players/:id`, `PATCH /players/:id` | Público; editar el propio jugador o el admin | Ficha (fecha de nacimiento e identificación privadas) |

Reglas: un jugador por equipo y temporada con mensaje “X ya está inscrito en Y en esta liga”; máximo de jugadores;
plazo de altas y bajas (los pendientes se pueden quitar siempre); edad de la categoría al validar y al dar de alta.

## Endpoints (módulo 5: partidos y cédula)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /matches?date&mine&seasonId&status` | Público (`mine` con sesión) | Agenda: del día, del árbitro, del DT o del jugador |
| `GET /matches/:id` | Público | Marcador, eventos, alineaciones, árbitros; al capturista además los elegibles |
| `PUT /matches/:id/lineup` | Admin o DT del equipo | Titulares y formación antes del partido |
| `POST /matches/:id/checkin` | Árbitro asignado, capturista o admin | Pase de lista; rechaza suspendidos, pendientes y sin asistencia mínima en liguilla |
| `POST /matches/:id/start`, `/halftime`, `/finish` | Captura | Reloj; no inicia sin el mínimo de presentes |
| `POST /matches/:id/events`, `DELETE /matches/:id/events/:eventId` | Captura | Evento en vivo (idempotente por `syncId`); deshacer anula sin borrar |
| `POST /matches/:id/quick-result` | Captura | Captura rápida al final |
| `POST /matches/:id/penalties` | Captura | Tanda tras empate (si la liga la usa) |
| `POST /matches/:id/sign` | Captura | Firma: cumplen los suspendidos, suspensiones nuevas, cargos y avisos |
| `POST /matches/:id/forfeit` | Captura | No presentación: marcador de reglamento, resta y conteo |
| `PUT /matches/:id/result` | Admin | Corrección con motivo: recalcula marcador y suspensiones; cancela multas que ya no aplican |
| `POST /matches/:id/status` | Admin | Suspender o cancelar (un suspendido se reprograma) |

### Tiempo real (Socket.IO)

- Ruta `/socket.io` (sin barra final; detrás del front queda en `/api/socket.io`). Sin sesión: cualquiera puede escuchar.
- Evento único `match` con `{ id }`. Se emite después de confirmar cada cambio de un partido (pase de lista, reloj, eventos, captura rápida, penales, cédula, no presentación, corrección, estado, alineación y reprogramación).
- Nunca lleva datos: el cliente vuelve a pedir el partido, las listas, la tabla y las estadísticas por REST, así se respetan los permisos (ligas privadas, elegibles del árbitro).
- Solo acepta conexiones sin `Origin` o desde `WEB_ORIGIN`, igual que `originCheck`.
- Un solo proceso, sin adaptador Redis: suficiente para una instancia (ROADMAP 8.1).

## Endpoints (módulo 6: tabla, liguilla, disciplina y pagos)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /seasons/:id/standings?round&live` | Público | Tabla con desempates configurables, ajustes, descansos, fair play y zonas |
| `GET /seasons/:id/stats` | Público | Goleo, asistencias, tarjetas, jugador del partido, fair play |
| `POST /seasons/:id/playoffs` | Admin | Liguilla con la fase regular cerrada (1vN, 2vN-1…) |
| `GET /seasons/:id/playoffs` | Público | Cuadro con series y su estado |
| `POST /seasons/:id/playoffs/advance` | Admin | Siguiente juego (mejor de 3), siguiente ronda, tercer lugar o campeón |
| `POST /seasons/:id/close` | Admin | Cierra: campeón (por liguilla o tabla), descensos y liga destino |
| `GET /leagues/:id/champions` | Público | Salón de la fama |
| `GET /seasons/:id/sanctions`, `POST /sanctions`, `POST /sanctions/:id/lift` | Admin (DT consulta) | Sanciones manuales y levantarlas |
| `GET|POST /seasons/:id/adjustments`, `DELETE /adjustments/:id` | Público consulta, admin modifica | Ajustes de puntos con motivo |
| `GET /payments`, `GET /seasons/:id/payments/summary` | Admin | Cargos y resumen (vencido = pendiente con fecha pasada) |
| `GET /season-teams/:id/account` | Admin o cuerpo técnico | Estado de cuenta |
| `POST /payments`, `/payments/:id/pay`, `/payments/:id/cancel` | Admin | Cargo manual, registro de pago, cancelación |

Cargos automáticos (con el módulo de pagos activo): inscripción al inscribir (vence al iniciar la temporada),
arbitraje de ambos equipos y multa por roja al firmar cada cédula.

Pendiente para fases siguientes: envío real por WhatsApp/correo (hoy `DevMessenger` escribe los códigos en el log)
limpieza de imágenes subidas que nunca se usaron, y tiempo real (Socket.IO) para marcador y tabla en vivo.
Límite conocido: al corregir un resultado se recalculan las suspensiones de ese partido, no la acumulación de amarillas de partidos posteriores.
