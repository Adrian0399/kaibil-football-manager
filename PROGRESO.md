# Punto de trabajo — KaibilFootball

> Actualizado: 2026-12-10. Rama `feat/base-tecnica` (sin merge, sin remoto). El front funciona sobre la API real y el marcador y la tabla se actualizan en tiempo real (Socket.IO). Auditoría de venta en `CHECKLIST.md`.

## Cómo levantarlo

```bash
pnpm install
pnpm db:up                                        # PostgreSQL 18 local (puerto 5433), base `Football-TKT`
cp apps/api/.env.example apps/api/.env            # y cambia los secretos
pnpm --filter @kaibil/api dev                     # API en :4000 (aplica migraciones al arrancar)
pnpm --filter @kaibil/api seed:tkt                # solo con base vacía: carga Las TKT completa (~1 min)
pnpm --filter @kaibil/web dev                     # Front en :3000, ve la API en /api
```

La base de desarrollo se llama `Football-TKT`. Con un volumen de Docker creado antes del cambio, renómbrala:
`docker exec kaibil-dev-db-1 psql -U kaibil -d postgres -c 'alter database kaibil rename to "Football-TKT"'`.
Las pruebas crean y borran sus propias bases (se conectan a `postgres` para hacerlo).

### Seed de Las TKT (`apps/api/scripts/seed-tkt.ts`)

4 canchas, 20 ligas 7v7, 317 equipos, 3,170 jugadores con foto (validados), ~2,480 partidos. Cada liga arranca en una fecha distinta (`WEEKS_AGO` en el script, contado desde el lunes de la semana en que se corre), así que al cargar quedan en distintos momentos:

| Estado | Ligas |
|---|---|
| Terminada (campeón, temporada cerrada) | lunes 2da, martes 1ra femenil, sábado Sub 9, sábado 4ta |
| En liguilla (siguiente fase programada esta semana) | lunes 1ra (final), jueves 2da (cuartos), viernes 1ra (semis), sábado femenil (semis), domingo 1ra (final) |
| A media temporada | martes 2da femenil, miércoles Sub 15, jueves 1ra, sábado Sub 11, sábado 3ra y 1ra, domingo 2da |
| Arrancando (1 a 3 jornadas) | miércoles Sub 13, viernes 2da, sábado 2da, domingo 3ra |

Los partidos pasados se juegan por la propia API y se firman:

- Pase de lista de 7 a 10 presentes. El 80 % se registra en vivo con minutos y el 20 % con captura rápida.
- Goles con distribución de Poisson y fuerza por equipo: unos dominan y otros sufren. Salen unos 5 goles por partido en 7v7 y el local gana cerca del 48 %.
- Goleadores según posición, con una estrella por equipo. El 62 % de los goles tiene asistencia (adultos).
- Penales, autogoles, amarillas, rojas y MVP en las ligas de 1ra fuerza.
- Las suspensiones salen solas de las tarjetas.
- Hay no presentaciones ocasionales y penales cuando la liguilla termina empatada.
- Al final hay lesionados en las ligas activas. En pagos, las ligas terminadas liquidaron todo y las activas deben algo (unos equipos morosos).

La configuración varía por liga:

- Liguilla de 8, de 16 en la liga de 24 equipos y de 4 en la de 10.
- Tercer lugar y MVP en las de 1ra fuerza.
- Mínimo de 3 asistencias para jugar la liguilla en adultos.
- Las edades de los niños se validan a la fecha de inicio de su temporada.

| Día | Ligas | Horarios | Equipos |
|---|---|---|---|
| Lunes, jueves, viernes | 2da fuerza / 1ra fuerza | 7:00 y 7:50 pm / 9:40 y 10:30 pm | 16/16 cada una |
| Martes | 2da fuerza femenil / 1ra fuerza femenil | igual | 16/16 |
| Miércoles | Sub 13 / Sub 15 (edades 11-12 y 13-14) | igual | 16/16 |
| Sábado mañana | Infantil Sub 9 / Sub 11 / Femenil | 8:00, 8:50 / 9:40, 10:30 / 11:40 am, 12:30 pm | 16/16 |
| Sábado tarde | 4ta, 3ra, 2da y 1ra fuerza (cupo 16) | 6:00 a 10:10 pm, comparten las 24 casillas | 10, 12, 13, 15 |
| Domingo | 1ra fuerza / 2da fuerza / 3ra fuerza | 8:00, 8:50 / 9:40, 10:30, 11:40 / 12:30, 1:20, 2:10 pm | 16/16, 24/24, 19 de 24 |

- 14 ligas llenas, 4 incompletas y 2 de cupo 24. Las ligas con número impar de equipos tienen un descanso por jornada (47 en total).
- El domingo se extiende a las 2:10 pm: 16 + 24 + 19 equipos necesitan 29 partidos por jornada y hasta las 12:30 caben 24.
- 6 árbitros, cada uno descansa un día (lunes a sábado; el domingo trabajan todos). Ninguno tiene partido en su día de descanso ni dos a la vez.
- 50 jugadores juegan en dos ligas (entre semana y fin de semana). 46 DT llevan varios equipos, 23 de ellos en ligas distintas.
- Se saltan 24 y 25 de diciembre, 31 de diciembre y 1 de enero: las ligas de jueves y viernes recorren esas semanas.
- Programar por primera vez un partido sin fecha (los de liguilla nacen así) ya no lo marca como "reprogramado" ni pide motivo; el aviso dice "Partido programado". Cambiar un partido que ya tenía fecha sigue pidiendo motivo.

Cuentas (contraseña `demo1234`):

| Cuenta | Rol |
|---|---|
| `adrian.olvera@lastkt.mx`, `mariana.trevino@lastkt.mx` | Administradores |
| `carlos.ruiz@`, `miguel.salinas@`, `roberto.cantu@`, `javier.villarreal@`, `oscar.elizondo@`, `hector.benavides@lastkt.mx` | Árbitros (descansan lunes a sábado, en ese orden) |
| `jorge.medina@lastkt.mx` | DT de 2 equipos de la Liga lunes 1ra fuerza y 1 de la Liga domingo 2da fuerza |
| `luis.angel@lastkt.mx` | Jugador en la Liga lunes 1ra fuerza y la Liga sábado 1ra fuerza |
| `ana.lucia@lastkt.mx` | Jugadora en la Liga martes 1ra fuerza femenil y la Liga sábado femenil |

Los códigos por WhatsApp y de recuperación se escriben en el log de la API (aún no se envían).

Sin el seed: abre `/configuracion-inicial` con la base vacía y sigue el primer arranque.

## Verificado en navegador (2026-11-10)

- Recorrido con las 4 cuentas por todas las pantallas sin errores de consola ni respuestas fallidas de la API.
- Árbitro desde la interfaz: pase de lista, iniciar, gol (1-0), deshacer (0-0).
- Admin desde la interfaz: asistente de nueva liga → liga, temporada, 8 equipos y calendario publicado.
- Corregido un desfase de hidratación: las consultas no entregan datos hasta terminar de hidratar (`useHydrated`).

## Estructura

- `packages/domain`: `roundRobin`, `restingTeams`, `roundCapacity`, `computeStandings`, `playoffSeeds`. Lo usarán también la API.
- `apps/web/src/lib/api/`: cliente de la API (renovación automática de sesión), tipos de respuesta y hooks (TanStack Query).
- `apps/web/src/components/screens/`: una pantalla por archivo. `shell.tsx` tiene `RequireAuth` (protección por rol).
- `apps/web/src/app/(acceso)/`: login, registro, recuperar, configuración inicial (sin encabezado).
- `apps/web/src/app/(prototipo)/`: resto de pantallas.

## Pantallas

| Ruta | Quién | Qué hace |
|---|---|---|
| `/` | Público | Portada: en vivo, ligas, próximos y resultados |
| `/login` | Público | Contraseña o código por WhatsApp, cuentas demo |
| `/registro` | Público | Alta con código de invitación (foto obligatoria para jugadores) |
| `/recuperar` | Público | Código + contraseña nueva |
| `/configuracion-inicial` | Primer arranque | Marca, primer admin, primera sede |
| `/inicio` | Con sesión | Panel por rol (admin, árbitro, DT, jugador) |
| `/ligas`, `/ligas/[id]` | Público | Tabla (por jornada y en vivo), jornadas, liguilla, goleo, equipos, reglas. Admin: editar reglas, ajustes de puntos, generar liguilla, coronar campeón, simular (demo) |
| `/partidos/[id]` | Público | Marcador, eventos, alineaciones, cédula. Admin: reprogramar con detección de conflictos, asignar árbitro, corregir resultado validado |
| `/partidos/[id]/arbitro` | Árbitro asignado, admin | Pase de lista, en vivo o captura rápida, firma de cédula |
| `/equipos/[id]` | Público | Plantel, partidos. DT/admin: invitar (regla uno por liga), baja, alineación, estado de cuenta |
| `/jugadores/[id]` | Público | Perfil, stats por liga, credencial por equipo |
| `/calendario`, `/en-vivo`, `/sedes` | Público | Admin en sedes: alta/edición de sedes y canchas, bloqueos |
| `/notificaciones`, `/perfil` | Con sesión | Avisos por usuario/equipo; datos, foto, preferencias, contraseña |
| `/admin` | Admin | Panel de módulos y primeros pasos |
| `/admin/nueva-liga` | Admin | Asistente de 5 pasos con calendario automático |
| `/admin/usuarios` | Admin | Cuentas, roles, activar/desactivar, validar registros, invitaciones |
| `/admin/equipos` | Admin | Editar nombre, colores y DT |
| `/admin/disciplina` | Admin | Sanciones activas/historial, sanción manual, levantar |
| `/admin/pagos` | Admin | Resumen, saldo por equipo, cobrar, nuevo cargo |
| `/admin/bitacora` | Admin | Auditoría con búsqueda |
| `/admin/configuracion` | Admin | Marca, contacto, paquete y módulos, cuotas |

Módulos que se apagan desde configuración: en vivo, liguilla, estadísticas, pagos.

## Mapa de la API (de `store.tsx` a endpoints)

| Acción del store | Endpoint sugerido | Tablas (ROADMAP §6) |
|---|---|---|
| login (contraseña / OTP), recuperar | `POST /auth/login`, `/auth/otp`, `/auth/reset` | Usuario |
| `setup` | `POST /instancia/setup` (solo si no hay admin) | ConfiguracionInstancia, Usuario, Sede |
| `updateConfig` | `PATCH /instancia` | ConfiguracionInstancia |
| `updateUser` | `PATCH /usuarios/:id`, `PATCH /me` | Usuario, RolUsuario |
| `createInvite`, `acceptInvite` | `POST /invitaciones`, `POST /invitaciones/:codigo/aceptar` | Invitacion (nueva), Usuario, Plantel |
| `validatePlayer` | `POST /jugadores/:id/validar` | Plantel.estado |
| `saveVenue`, `addBlock`, `removeBlock` | `PUT /sedes/:id`, `POST/DELETE /canchas/:id/bloqueos` | Sede, Cancha, BloqueoCancha |
| `createLeague` | `POST /ligas` (genera calendario en el servidor con `@kaibil/domain`) | Liga, Temporada, HorarioTemporada, Equipo, EquipoTemporada, Jornada, Partido |
| `updateLeague` | `PATCH /temporadas/:id` | Temporada (config JSON) |
| `updateTeam` | `PATCH /equipos/:id` | Equipo, StaffEquipo |
| `reschedule` | `PATCH /partidos/:id` (valida conflictos en el servidor) | Partido, ArbitroPartido |
| `addMatches` (liguilla), `setChampion` | `POST /temporadas/:id/liguilla`, `POST /temporadas/:id/cerrar` | Jornada, Partido, Temporada |
| `invite`, `removePlayer`, `setLineup`, `updatePlayer` | `POST/DELETE /equipos/:id/plantel`, `PUT /partidos/:id/alineacion` | Plantel (UNIQUE jugador+temporada), Alineacion |
| `checkIn`, `startPeriod`, `halftime`, `addEvent`, `undoEvent`, `finish`, `quickResult` | `POST /matches/:id/checkin`, `/start`, `/halftime`, `/finish`, `/events`, `/quick-result` + Socket.IO (evento `match`) | EventoPartido (con `sync_id` para offline) |
| `sign` | `POST /partidos/:id/cedula` (suspensiones, cargos y avisos en una transacción) | Partido, Sancion, Pago, Notificacion |
| `correctMatch` | `PUT /partidos/:id/eventos` (solo admin, motivo obligatorio) | EventoPartido, Auditoria |
| `addSanction`, `liftSanction` | `POST /sanciones`, `POST /sanciones/:id/levantar` | Sancion |
| `addAdjustment`, `removeAdjustment` | `POST/DELETE /temporadas/:id/ajustes` | AjusteTabla |
| `addPayment`, `pay` | `POST /pagos`, `POST /pagos/:id/cobrar` | Pago |
| `readNotifications` | `POST /notificaciones/leidas` | Notificacion (nueva, por usuario) |
| `simulateRound` | Solo demo, no va a la API | — |

Diferencias con el borrador del ROADMAP §6 que salieron de la demo:
- Falta `Invitacion (codigo, rol, equipo_id, jugador_id, creada_por, usada_por)` y `Notificacion (usuario_id, titulo, cuerpo, href, leida)`.
- `Usuario` necesita `activo` y preferencias de aviso (`whatsapp`, `email`, `push`).
- `Temporada.config_disciplina`: `amarillas_para_suspension`, `partidos_por_roja`.
- `Temporada` guarda campeón, subcampeón y tercer lugar (salón de la fama).

## Verificación (2026-11-10)

- `pnpm typecheck`, `pnpm lint` y `pnpm build` pasan.
- Recorrido automatizado con Chrome headless, todo correcto: login malo y bueno; temporada de la Liga Dominical simulada hasta coronar campeón; conflicto de cancha al reprogramar; DT invita jugador, el jugador se registra con foto, el admin lo valida; sanción manual; cobro de un pago; bitácora; primer arranque de una instancia vacía.
- Capturas en 1280 y 390 px sin desbordes de página.

## Base técnica (rama `feat/base-tecnica`, 2026-11-10)

- Decisiones del ROADMAP §11 registradas (liguilla configurable, descenso opcional, tarjeta azul, mínimo de asistencias, sin grupos).
- `packages/domain`: tabla con desempates configurables y minitabla real para 3+ empatados, ajustes y descansos; motor de horarios por día con festivos, bloqueos, canchas ocupadas y rotación (`scheduleSeason`); conflictos al mover (`moveConflicts`); series de liguilla (único o mejor de 3; penales, shootouts o tabla); elegibilidad por asistencia; suspensiones (roja, doble amarilla, acumulación, azul). 60 pruebas, incluidos los casos 12.1, 12.2, 12.5 y 12.6.
- `packages/contracts`: zod compartido (enums, `SeasonConfig` con defaults y validaciones cruzadas, auth, invitaciones, instancia). 10 pruebas.
- `packages/db`: esquema Drizzle (PostgreSQL 18, uuid v7), migración `0000_inicial`, restricciones críticas en la base. 14 pruebas contra PostgreSQL real.
- `infra/compose/dev.yml` (PostgreSQL local, puerto 5433) y CI en GitHub Actions (typecheck, lint, pruebas con PostgreSQL, migraciones al día, build).
- Comandos: `pnpm db:up`, `pnpm db:migrate`, `pnpm test`.

**Interpretación a confirmar:** "mínimo de asistencias para liguilla" = partidos asistidos (pase de lista), no pases de gol. Ambos existen y son configurables.

## API (rama `feat/base-tecnica`) — backend del MVP completo

Ver `apps/api/README.md` (endpoints, seguridad, convenciones). 104 pruebas de punta a punta contra PostgreSQL real; 190 en el monorepo.

| Módulo | Contenido |
|---|---|
| 1 | Autenticación (contraseña, código por WhatsApp, recuperación), primer arranque, configuración, usuarios y roles, invitaciones, bitácora, avisos |
| 2 | Sedes, canchas, imágenes (procesadas, sin metadatos), galerías, bloqueos, ocupación |
| 3 | Ligas, temporadas, inscripción con lista de espera, calendario (borrador → publicación), mover partidos con conflictos |
| 4 | Equipos, cuerpo técnico, planteles, validación (foto, edad), transferencias, fichas |
| 5 | Partidos: pase de lista con elegibles, en vivo, captura rápida, penales, firma con suspensiones y cargos, corrección, no presentación |
| 6 | Tabla, estadísticas, liguilla (único o mejor de 3; penales, shootouts o tabla; tercer lugar), cierre con descenso, sanciones manuales, ajustes, pagos |

Decisiones tomadas en el camino:
- Archivos en volumen local por defecto (MinIO dejó de publicar imágenes comunitarias); S3 compatible opcional.
- Inyección explícita con `@Inject` para que la API corra igual con tsx, esbuild y vitest.
- "Vencido" se calcula al leer (pendiente con fecha pasada): no hace falta una tarea programada.

## Tiempo real (2026-11-18)

- API: `apps/api/src/realtime/realtime.service.ts`. Socket.IO sobre el mismo servidor de Fastify, en `/socket.io`.
- Un solo evento, `match` con `{ id }`, después de confirmar cada cambio de un partido: pase de lista, reloj, eventos, deshacer, captura rápida, penales, cédula, no presentación, corrección, estado, alineación y reprogramación. Se emite desde los controllers.
- El aviso no lleva datos. El front vuelve a pedir por REST el partido, las listas, la tabla, las estadísticas, la liguilla y las jornadas, pero solo las consultas que están en pantalla. Así se respetan los permisos.
- Front: componente `Realtime` en `apps/web/src/lib/api/hooks.tsx`, montado en `ApiProvider`. Junta los avisos seguidos (300 ms) y al reconectar refresca todo lo de partidos.
- Se quitó el sondeo periódico (`refetchInterval`) de portada, en vivo, inicio, partido, árbitro y tabla. Solo quedan los avisos (`/notifications`, cada 60 s).
- Rechaza sockets de otro origen. Sin adaptador Redis: un proceso por instancia.
- Next quita la barra final de las rutas, así que cliente y servidor usan `addTrailingSlash: false`. El proxy `/api` de Next hace bien el upgrade a websocket.
- Verificado: 3 pruebas nuevas en `apps/api/test/realtime.test.ts` (aviso tras un cambio, sin aviso si falla, rechazo de otro origen). En Chrome headless, un gol registrado desde otro cliente aparece en `/partidos/[id]` en ~330 ms sin recargar.

## Calendario por mes (2026-11-18)

- Antes, el calendario pedía 3 meses fijos y la API cortaba en 300 partidos sin avisar. Con la sede llena solo se veía del 1 al 19 de octubre.
- Ahora el calendario pide el mes visible y vuelve a pedir al navegar. Mientras carga, conserva el mes anterior (`useApi(..., { keepPrevious: true })`).
- El filtro por liga va al servidor (`/matches?leagueId=`).
- API: los rangos `from`/`to` no pueden pasar de 62 días (`MATCH_RANGE_DAYS`).
- API: las consultas acotadas (día, rango, temporada o equipo) devuelven hasta 2,000 partidos. Las abiertas siguen limitadas a 300.

## Verificación (2026-11-18)

- 195 pruebas pasan (62 domain, 10 contracts, 14 db, 109 API). También pasan `pnpm typecheck` y `pnpm lint`. `pnpm build` se verificó antes del cambio del calendario; no se repitió para no pisar el `next dev` en curso.
- Los 401 de `/auth/me` y `/auth/refresh` en la consola de un visitante sin sesión son esperados: es la revisión de sesión.

## Auditoría de venta (2026-12-10)

Resultado completo en `CHECKLIST.md`.

- 147 comprobaciones en un Chrome real (escritorio y celular), con todos los roles: 146 bien y 1 aviso (CSP y HSTS van en Caddy).
- Encontré y corregí 15 fallas. Las más serias: "Deshacer" del árbitro anulaba el evento equivocado con un toque rápido, y la captura rápida no registraba asistencia para la liguilla.
- Las demás: reprogramar sin cancha preseleccionada, el buscador de sanciones sin filtrar por temporada, fechas límite y de cierre calculadas en UTC, el DT sin selector de equipos, y `/laboratorio` y `/catalogo` públicas en producción. También faltaban encabezados de seguridad.
- API nueva: `POST /matches/:id/events/undo`, `GET /players?seasonId=` y `lastClosedSeason` en `GET /leagues`. Helper `common/local-date.ts` para la fecha de hoy en la zona de la instancia.
- Seed: las fechas de sanciones, cobros, avisos y bitácora son las de su partido (paso 9/9, con SQL directo; solo toca fechas). Los pagos dependen de la antigüedad del cargo.
- Scripts de la auditoría en `e2e/auditoria/` (`npm run auditoria`).

## Siguiente

Ver `CHECKLIST.md`, sección 11. Bloqueantes para vender:

1. Envío real de códigos y avisos por WhatsApp y correo. Hoy se escriben en el log de la API (`DevMessenger`).
2. Despliegue: Dockerfiles, `docker-compose` de una instancia (web, API, PostgreSQL y Caddy con HTTPS, HSTS, CSP y websocket en `/api/socket.io`) y dominio.
3. Respaldos diarios de la base y las fotos, con una restauración probada.
4. Commit y remoto: todo desde noviembre está sin commit.

El seed tarda ~90 s. Para recargar: base vacía (`drop/create database "Football-TKT"`), borra `apps/api/storage/`, arranca la API y corre `seed:tkt`.

## Pendiente (fuera del MVP)

- Divisiones/ascenso, exportar la cédula a PDF/imagen.
- Modo offline real del árbitro: la API ya acepta reenvíos sin duplicar (`syncId`), falta la cola en el navegador.
