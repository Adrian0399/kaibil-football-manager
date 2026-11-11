# Punto de trabajo — KaibilFootball

> Actualizado: 2026-11-10. Rama `feat/base-tecnica`. El front ya funciona sobre la API real (sin datos simulados).

## Cómo levantarlo

```bash
pnpm install
pnpm db:up                                        # PostgreSQL 18 local (puerto 5433)
cp apps/api/.env.example apps/api/.env            # y cambia los secretos
pnpm --filter @kaibil/api dev                     # API en :4000 (aplica migraciones al arrancar)
pnpm --filter @kaibil/api demo:seed               # solo con base vacía: carga Las TKT completa (~12 s)
pnpm --filter @kaibil/web dev                     # Front en :3000, ve la API en /api
```

Cuentas de la demo (contraseña `demo1234`): `adrian.olvera@lastkt.mx` (admin), `carlos.ruiz@lastkt.mx` (árbitro),
`jorge.medina@lastkt.mx` (DT de Tigres FC), `luis.angel@lastkt.mx` (jugador en Tigres FC y Pumas Kaibil).
Los códigos por WhatsApp y de recuperación se escriben en el log de la API (aún no se envían).

Sin la demo: abre `/configuracion-inicial` con la base vacía y sigue el primer arranque.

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
| `checkIn`, `startPeriod`, `halftime`, `addEvent`, `undoEvent`, `finish`, `quickResult` | `POST /partidos/:id/eventos` + Socket.IO `partido:{id}` | EventoPartido (con `sync_id` para offline) |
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

## Siguiente: conectar el front a la API

1. Cliente de la API en `apps/web` (tipos de `@kaibil/contracts`, manejo de errores `{ error: { code, message, fields } }`, refresh automático).
2. Reemplazar `lib/proto` pantalla por pantalla: acceso → admin → sedes → ligas/calendario → equipos → partido/árbitro → tabla/liguilla → pagos.
3. Tiempo real (Socket.IO) para marcador y tabla en vivo.
4. Pruebas end-to-end con Playwright sobre la app completa.
5. Docker Compose de una instancia (web, api, PostgreSQL, Caddy) y despliegue de prueba.

## Pendiente

- Primer commit del repo (aún no hay commits).
- Empezar `packages/db` (esquema) y `apps/api` (NestJS) siguiendo el mapa de arriba.
- En la demo no están: cambio de DT entre varios equipos (selector), divisiones/ascenso, partido de tercer lugar, penales en liguilla, exportar a PDF/imagen, modo offline real del árbitro.
