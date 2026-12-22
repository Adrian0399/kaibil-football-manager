# Checklist de venta — KaibilFootball

> Auditoría del 2026-12-10 sobre la instancia de Las TKT, rama `feat/base-tecnica`: 20 ligas, 317 equipos, 3,170 jugadores y unos 2,480 partidos, en distintos momentos de la temporada (terminadas, en liguilla, a media temporada y arrancando).

## Veredicto

**Listo para demostrar y para un piloto acompañado con Las TKT. Todavía no está listo para vender y dejar operando solo.**

Todo lo que un dueño, un árbitro, un DT o un jugador hace en pantalla funciona. Las 15 fallas que encontré están corregidas y verificadas. Lo que falta no está en las pantallas sino en la operación:

1. Los códigos por WhatsApp y de recuperación de contraseña no se envían: solo se escriben en el log del servidor.
2. No hay despliegue de producción: faltan los Dockerfiles, el compose con Caddy (HTTPS) y el dominio.
3. No hay respaldos automáticos de la base ni de las fotos.

Con esos tres resueltos se puede cobrar la instalación al primer dueño. La sección 11 lista el resto en orden.

## Cómo se probó

- Chrome real en escritorio (1280 px) y celular (390 px), con una cuenta de cada rol y los datos del seed (`pnpm --filter @kaibil/api seed:tkt`).
- **147 comprobaciones en navegador: 146 bien, 1 aviso.** Además pasan 195 pruebas automáticas (62 domain, 10 contracts, 14 db, 109 API), `typecheck`, `lint` y el build de producción.
- Los scripts quedaron en `e2e/auditoria/` para repetir todo con `npm run auditoria` (ver su README).
- 2026-12-17: evidencia por rol con una captura por paso (público, administrador, capturista, árbitro, DT y jugador; 257 pasos) en `e2e/evidencia/` con `npm run evidencia`. Arma un PDF por rol y encontró las fallas 16 a 18.

**Leyenda:** ✅ funciona · 🔧 tenía una falla: corregida y verificada · ⚠️ funciona, con un detalle · ❌ no existe todavía · ➖ no se probó en esta ronda

## 1. Público (sin cuenta)

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Portada, ligas, calendario, en vivo, sedes y aviso de privacidad | 21 pantallas en escritorio y celular, menos de 1.3 s, sin desbordes ni errores |
| 🔧 | Portada: tarjetas de ligas terminadas | Salían vacías; ahora muestran al campeón y si hay inscripciones abiertas |
| ✅ | Liga: tabla, jornadas, liguilla (cuadro y campeón), estadísticas, equipos y reglas | Probado en una liga terminada, una en liguilla y una en curso |
| ✅ | Partido: marcador, eventos, alineaciones y cédula | |
| 🔧 | Eventos capturados al final (sin minuto) | Mostraban "0'"; ahora no muestran minuto |
| ✅ | Ficha de equipo y de jugador (estadísticas por liga) | |
| 🔧 | Calendario por mes | Antes solo se veían 19 días de octubre; ahora carga cada mes y filtra por liga (arreglado el 2026-11-18) |
| ✅ | Tiempo real | Un gol aparece en la pantalla pública en ~1 s sin recargar, igual que el resultado final |
| ✅ | Modo oscuro | Sigue la preferencia del teléfono |

## 2. Acceso y cuentas

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Entrar con contraseña; contraseña incorrecta | Mensaje: "El correo, teléfono o contraseña no coinciden" |
| ⚠️ | Entrar con código por WhatsApp | Funciona, pero el código solo se escribe en el log de la API (ver 11) |
| ⚠️ | Recuperar contraseña | Igual: el código no llega al usuario |
| ✅ | Registro de jugador desde el celular con código de invitación y foto | Queda pendiente hasta que el admin lo valida |
| ✅ | Cerrar sesión; cambiar contraseña (cierra las otras sesiones) | |
| ✅ | Protección por rol | Un jugador ve "No tienes acceso a esta sección" en `/admin/*`; la API responde 403 |
| ➖ | Primer arranque (`/configuracion-inicial`) | Lo cubren las pruebas de API; en navegador se probó el 2026-11-10 |

## 3. Administrador

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Asistente de nueva liga (5 pasos) | Liga de veteranos el domingo a las 3 pm: 7 jornadas de 4 partidos, sin chocar con la liga de 3ra; avisa si faltan horarios |
| ✅ | Abrir la siguiente temporada de una liga terminada | Con los mismos 16 equipos, en inscripciones |
| ✅ | Validar el registro de un jugador nuevo | |
| ✅ | Invitar usuarios (árbitro, DT, admin, capturista) | Muestra el código y el enlace para compartir |
| 🔧 | Lista de usuarios | Con más de 100 resultados no avisaba; ahora indica cómo afinar la búsqueda |
| ✅ | Editar nombre y colores de un equipo | |
| 🔧 | Sanción manual y levantarla | El buscador ofrecía jugadores de otras ligas y fallaba al aplicar; ahora solo los de la temporada elegida |
| ✅ | Cobrar un adeudo y agregar un cargo (multa) | |
| 🔧 | Pagos de temporadas cerradas | No se podían consultar; ahora aparecen como "(cerrada)" |
| ✅ | Bitácora con búsqueda | La sanción aparece con el nombre del jugador |
| ✅ | Configuración (datos de contacto) | |
| 🔧 | Reprogramar partido o cambiar árbitro | La cancha actual no venía seleccionada y "Guardar" quedaba deshabilitado sin explicación |
| ✅ | Choques al reprogramar | "El árbitro tiene otro partido a esa hora. La cancha ya tiene un partido a esa hora" |
| ✅ | Corregir un resultado validado (con motivo) | |
| ✅ | Suspender un partido (lluvia) | |
| ✅ | Bloquear una cancha por mantenimiento | Avisa cuántos partidos hay ese día en esa cancha |
| ✅ | Pantallas del admin en celular | Sin desbordes |

## 4. Árbitro (celular)

| Estado | Qué | Nota |
|---|---|---|
| ✅ | "Mis partidos de hoy" | |
| ✅ | Pase de lista | Los suspendidos y los registros sin validar salen bloqueados |
| ✅ | Iniciar, medio tiempo, 2.º tiempo y terminar (con confirmación) | |
| ✅ | Gol y tarjeta en 2 toques | |
| 🔧 | Deshacer | **Grave:** con un toque rápido anulaba el evento anterior (borraba un gol en lugar de la tarjeta). Ahora el servidor anula el último registrado y el botón espera a que se guarde |
| 🔧 | Captura rápida al final | No pasaba lista: los jugadores no sumaban asistencias y podían quedar fuera de la liguilla. Ahora pide el pase de lista primero |
| ✅ | Liguilla empatada | Bloquea la firma hasta capturar los penales; la serie avanza con el ganador |
| ✅ | Observaciones y firma de la cédula | Actualiza tabla, goleo y suspensiones |
| ✅ | No presentación ("No llegó") | Marcador de reglamento 0-3 |
| ✅ | Un árbitro no asignado no puede capturar | Pantalla y API lo rechazan |
| 🔧 | Botón "Escanear credencial" | No hacía nada; se quitó hasta que exista la función |

## 5. Director técnico (celular)

| Estado | Qué | Nota |
|---|---|---|
| 🔧 | DT con varios equipos | Solo veía el primero; ahora elige entre sus equipos en el inicio y el menú dice "Mis equipos" |
| 🔧 | "Armar alineación" | Lo sugería en equipos sin partidos próximos; ahora dice "Sin partidos próximos" |
| ✅ | Plantel; marcar lesionado y dar de alta | |
| 🔧 | Plantel en celular | Los nombres se cortaban; ahora caben en dos líneas |
| ✅ | Agregar a un jugador que ya juega en otra liga | |
| ✅ | Alineación del próximo partido (7 titulares en la cancha) | El árbitro la ve en el pase de lista |
| ✅ | Estado de cuenta del equipo | |
| ⚠️ | Dar de baja a un jugador | Funciona, pero usa el diálogo nativo del navegador en vez del de la app |
| ✅ | No puede editar equipos ajenos | API: 403 |

## 6. Jugador (celular)

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Próximos partidos de todas sus ligas | |
| ✅ | Ficha con estadísticas por liga y credencial | |
| ✅ | Editar perfil, posición y pierna; preferencias de aviso | |
| ✅ | Notificaciones y marcar como leídas | |

## 7. Reglas de negocio (ROADMAP §5)

| Estado | Qué | Nota |
|---|---|---|
| ✅ | 5.1 Un jugador, un equipo por liga | "Adrián Elizondo Morales ya está inscrito en Titanes Mitras en esta liga." |
| ✅ | 5.2 Choques de cancha y de árbitro | Al generar el calendario y al reprogramar |
| ✅ | 5.3 Liga impar: un descanso por jornada | 19 de 19 jornadas en la liga de 19 equipos |
| ✅ | 5.4 No presentación | |
| ✅ | 5.5 Resultado validado: solo el admin lo corrige, con motivo | |
| ✅ | 5.6 Cupos | Liga llena: "Las inscripciones ya cerraron" |
| ✅ | 4.9 Tabla jornada a jornada | |
| ✅ | 4.11 Suspendido bloqueado en el pase de lista | |
| 🔧 | Fechas límite y cierre de temporada en hora local | Se usaba la fecha UTC: la fecha límite de altas cerraba a las 6 pm del último día y una temporada cerrada de noche quedaba con fecha del día siguiente |
| ⚠️ | Categoría femenil/varonil | No se valida: se puede inscribir a una jugadora en una liga varonil. La edad sí se valida; el sexo no existe en el modelo |

## 8. Seguridad

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Contraseñas con argon2; cookies de sesión HttpOnly y SameSite | |
| ✅ | Bloqueo tras muchos intentos de login | El intento 12 en un minuto responde 429 |
| ✅ | Peticiones desde otro sitio (CSRF) | 403 |
| ✅ | Fotos sin metadatos (EXIF) | Pruebas de API |
| 🔧 | Encabezados de seguridad | Faltaban; ahora salen X-Frame-Options, X-Content-Type-Options, Referrer-Policy y Permissions-Policy |
| ⚠️ | CSP y HSTS | Van en Caddy cuando exista el despliegue con HTTPS |
| 🔧 | `/laboratorio` y `/catalogo` | Eran públicas; en producción ahora responden 404 |

## 9. Datos de la demo

| Estado | Qué | Nota |
|---|---|---|
| ✅ | Estadísticas | ~5 goles por partido en 7v7, el local gana ~48 %, goleadores según posición, asistencias, tarjetas y MVP |
| 🔧 | Fechas | Sanciones, cobros, avisos y bitácora decían "hace 5 min"; ahora llevan la fecha de su partido |
| 🔧 | Pagos | Todos los equipos debían algo; ahora la deuda vieja casi siempre está pagada y lo pendiente se concentra en lo reciente y en unos morosos (70 de 259 equipos al corriente) |

## 10. Fallas encontradas y corregidas en esta auditoría

| # | Severidad | Falla | Dónde quedó el arreglo |
|---|---|---|---|
| 1 | Alta | "Deshacer" del árbitro anulaba el evento equivocado con un toque rápido | `POST /matches/:id/events/undo` y `referee.tsx`; prueba en `matches.test.ts` |
| 2 | Alta | La captura rápida no registraba asistencia (afecta quién juega la liguilla) | `referee.tsx`: pase de lista también en captura rápida |
| 3 | Media | Reprogramar no preseleccionaba la cancha; "Guardar" deshabilitado | `match.tsx` |
| 4 | Media | Sanción manual: buscador sin filtrar por temporada | `GET /players?seasonId=`; prueba en `teams.test.ts` |
| 5 | Media | Fecha límite de altas y cierre de temporada en UTC | `common/local-date.ts` |
| 6 | Media | DT con varios equipos sin selector | `home.tsx`, `shell.tsx` |
| 7 | Media | Páginas internas públicas en producción | `laboratorio/layout.tsx`, `catalogo/layout.tsx` |
| 8 | Media | Faltaban encabezados de seguridad | `next.config.ts` |
| 9 | Baja | Botón "Escanear credencial" sin función | `check-in-list.tsx` |
| 10 | Baja | Eventos sin minuto mostraban "0'" | `match-timeline.tsx` |
| 11 | Baja | Portada: ligas terminadas en blanco | `public-home.tsx` y `lastClosedSeason` en `GET /leagues` |
| 12 | Baja | Sin historial de pagos de temporadas cerradas | `admin-ops.tsx` |
| 13 | Baja | Usuarios: lista cortada en 100 sin aviso | `admin.tsx` |
| 14 | Baja | Plantel en celular con nombres cortados | `player-row.tsx`, `team.tsx` |
| 15 | Baja | "Armar alineación" sin partidos próximos | `home.tsx` |
| 16 | Media | Liguilla: los partidos programados decían "Por definir / Cancha por definir", y el cuadro mostraba una fecha fija de demostración ("Sábado 28 de noviembre, 18:00") en el partido pendiente (encontrada el 2026-12-17) | `GET /seasons/:id/playoffs` trae fecha, hora y cancha; `leagues.tsx`, `bracket.tsx`; prueba en `competition.test.ts` |
| 17 | Media | Inicio del capturista vacío ("No tienes partidos asignados hoy"). El del árbitro se iba a vaciar igual al acumular historia: sin rango, la API manda solo los 300 partidos más antiguos (2026-12-17) | `home.tsx`: pide los próximos 30 días y aparte las cédulas por firmar |
| 18 | Baja | Tras crear la temporada nueva, la liga seguía mostrando la cerrada hasta recargar (2026-12-17) | `new-league.tsx` |
| 19 | Media | En celular se desbordaban la portada (24 px), En vivo, el inicio del admin, los partidos del equipo y la alineación: las rejillas `grid lg:grid-cols-…` no tenían columna base y crecían al ancho del contenido. La auditoría anterior no lo veía porque medía con `innerWidth`, que Chrome agranda en emulación de celular (2026-12-18) | `grid-cols-1` en 34 rejillas de `components/screens/` |

## 11. Pendiente para vender

### Bloqueantes (antes de cobrar la instalación)

- [ ] **Envío real de mensajes.** WhatsApp Business (o SMS) para los códigos de acceso y avisos, y correo para recuperar contraseña. Hoy `DevMessenger` solo escribe en el log: un usuario real no puede entrar con código ni recuperar su contraseña.
- [ ] **Despliegue de producción.** Dockerfiles de web y API, `docker-compose` de una instancia (web, API, PostgreSQL y Caddy con HTTPS, HSTS, CSP y websocket en `/api/socket.io`), dominio o subdominio. `infra/` solo tiene el compose de desarrollo.
- [ ] **Respaldos.** Copia diaria de PostgreSQL y de las fotos (`STORAGE_DIR`) fuera del servidor, con una restauración probada.
- [ ] **Guardar el trabajo.** Todo lo de noviembre y diciembre (tiempo real, seed, calendario, arreglos de esta auditoría) está sin commit en `feat/base-tecnica`, y la rama no tiene remoto.

### Hallazgos abiertos de la evidencia del 2026-12-18 (`e2e/evidencia/`)

- [ ] **Delegado sin alta desde la app.** La API acepta el rol, pero ni el admin (Administrador, Árbitro, Capturista, DT) ni el DT pueden invitar a un delegado.
- [ ] **El delegado ve "Jugador nuevo" y la API le responde 403.** O se le permite invitar jugadores de su equipo o se oculta la opción.
- [ ] **"Capitán firmó" falso.** Al firmar el árbitro, la cédula dice "Capitán firmó" en los dos equipos; la firma del capitán no existe (el texto sale de `signedAt`).
- [ ] **Selector de DT con solo 100 cuentas.** En Equipos › Editar, el selector carga `/users?limit=100` (orden alfabético) sin buscador: con más de 3,000 cuentas no se puede asignar a la mayoría.

### Importantes (antes del segundo cliente)

- [ ] Monitoreo de errores y de disponibilidad (Sentry o similar) con alertas.
- [ ] Modo offline del árbitro (ROADMAP 4.8): en canchas con mala señal hoy no se puede capturar. La API ya evita duplicados (`syncId`); falta la cola en el navegador.
- [ ] Contrato, términos de servicio y aviso de privacidad con los datos formales del responsable (LFPDPPP). En ligas infantiles el aviso dice que la cuenta la crea el tutor, pero el registro no lo exige.
- [ ] Convertir `e2e/auditoria/` en una suite Playwright que corra en CI con su propia base.
- [ ] Script de alta de instancia e inventario de clientes (ROADMAP 8.2).
- [ ] Piloto con usuarios reales de Las TKT durante al menos una jornada completa.

### Deseables (ROADMAP fases 2 a 4)

- [ ] Recordatorios de partido 24 h y 2 h antes.
- [ ] Exportar la cédula, la tabla y el calendario a imagen o PDF para WhatsApp; suscripción iCal.
- [ ] Pagos en línea (Mercado Pago, OXXO, SPEI). Hoy se registran a mano.
- [ ] Validar la categoría femenil/varonil (requiere guardar el sexo del jugador).
- [ ] Escanear la credencial con QR en el pase de lista.
- [ ] Cambiar el diálogo nativo de "Dar de baja" por el de la app.
- [ ] Paquetes Básico/Pro/Premium activables y panel del proveedor.

## 12. Repetir la auditoría

```bash
pnpm db:up && pnpm dev                       # con una base vacía
pnpm --filter @kaibil/api seed:tkt           # el mismo día de la auditoría
cd e2e/auditoria && npm install && npm run auditoria
```

El resultado queda en `e2e/auditoria/salida/results.jsonl`, con capturas de cada falla.
