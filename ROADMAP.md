# KaibilFootball — Roadmap del Sistema

> Plataforma web responsive (PC, tablet, móvil) para gestionar ligas de fútbol, vendida a distintos dueños de ligas. **Cada dueño recibe su propia instancia aislada** (frontend + backend + base de datos).
>
> Documento vivo. Última actualización: 2026-11-06.

---

## Índice

1. [Visión y modelo de negocio](#1-visión-y-modelo-de-negocio)
2. [Conceptos clave (glosario)](#2-conceptos-clave-glosario)
3. [Roles y permisos](#3-roles-y-permisos)
4. [Módulos funcionales](#4-módulos-funcionales)
5. [Reglas de negocio críticas](#5-reglas-de-negocio-críticas)
6. [Modelo de datos (borrador)](#6-modelo-de-datos-borrador)
7. [Motor de calendario (generación de jornadas)](#7-motor-de-calendario-generación-de-jornadas)
8. [Arquitectura y stack sugerido](#8-arquitectura-y-stack-sugerido)
9. [Roadmap por fases](#9-roadmap-por-fases)
10. [Sugerencias adicionales](#10-sugerencias-adicionales)
11. [Decisiones](#11-decisiones-antes-preguntas-abiertas)
12. [Casos de prueba de referencia](#12-casos-de-prueba-de-referencia)

---

## 1. Visión y modelo de negocio

### 1.1 Objetivo
Gestionar de 1 a N ligas de fútbol por cada dueño: canchas, equipos, jugadores, calendario, resultados en tiempo real, estadísticas, tablas de posiciones y liguillas.

### 1.2 Modelo de despliegue: una instancia por dueño (single-tenant)
**Decisión:** cada dueño que compra el sistema (ej. "Las TKT") recibe **su propio despliegue independiente**:

```
Dueño "Las TKT"   →  servidor propio  →  frontend + backend + base de datos
Dueño "Liga X"    →  servidor propio  →  frontend + backend + base de datos
Dueño "Liga Y"    →  servidor propio  →  frontend + backend + base de datos
```

- **Un solo código fuente** (un repositorio) para todos los dueños. Lo que cambia entre instancias es solo la **configuración** (variables de entorno, marca, dominio) y los **datos**.
- Cada instancia tiene su dominio o subdominio (`lastkt.kaibilfootball.com` o `ligalastkt.com`).
- Dentro de una instancia, el dueño administra de 1 a N ligas, sedes, canchas, equipos y usuarios.

**Ventajas**
- Aislamiento total: los datos de un dueño nunca se mezclan con los de otro.
- Si una instancia falla o se satura (ej. una final con mucho tráfico en vivo), no afecta a los demás dueños.
- El código es más simple: no hace falta `organizacion_id` en cada tabla ni Row Level Security entre clientes.
- Es fácil entregar o migrar la instancia si un dueño la quiere en su propio servidor.
- Respaldos, restauraciones y bajas de clientes son independientes.

**Consecuencias a considerar**
- **Las cuentas no se comparten entre dueños**: un jugador que juega en ligas de dos dueños distintos necesita una cuenta en cada instancia. Dentro de una misma instancia sí tiene una sola cuenta para todas las ligas del dueño.
- **Actualizaciones**: cada versión nueva se despliega a N instancias. Esto exige automatización desde el inicio (ver 8.2).
- **Costo**: un servidor por dueño cuesta más que uno compartido. Se compensa con el precio de venta (ver 1.3).
- **Monitoreo**: hay que vigilar N servidores; se centraliza con herramientas de monitoreo (ver 8.2).

### 1.3 Esquema de venta sugerido
| Concepto | Descripción |
|---|---|
| Instalación (pago único) | Alta de la instancia, dominio, marca, carga inicial de sedes/canchas/ligas y capacitación |
| Mensualidad | Servidor, respaldos, actualizaciones, soporte |
| Extras | Dominio propio, pagos en línea, WhatsApp, módulos premium |

**Paquetes posibles** (activados por configuración de la instancia, no por código distinto):
| Paquete | Incluye |
|---|---|
| Básico | Calendario, resultados, tablas |
| Pro | + estadísticas, liguillas, tiempo real, app de árbitro |
| Premium | + dominio propio, cobros en línea, reportes, soporte prioritario |

> Los precios se definen tras validar con 2–3 dueños piloto (ej. Las TKT). La mensualidad debe cubrir el costo del servidor (aprox. USD 6–25 al mes por instancia) más tu margen.

---

## 2. Conceptos clave (glosario)

| Término | Definición |
|---|---|
| **Dueño (Cliente)** | Persona o empresa que compra el sistema y administra ligas. Cada dueño tiene su propia instancia. |
| **Instancia** | Despliegue independiente (frontend + backend + base de datos) de un dueño. |
| **Sede (Locación)** | Lugar físico con dirección y ubicación en mapa. Puede tener 1..N canchas. |
| **Cancha** | Campo de juego dentro de una sede. Tiene superficie, tamaño y fotos. |
| **Liga** | Competencia con identidad permanente (ej. "Liga Sabatina 7v7"). |
| **Temporada / Torneo** | Edición de una liga con fechas definidas (ej. "Apertura 2027"). La tabla, el calendario y los inscritos pertenecen a la temporada. |
| **División** | Nivel dentro de una liga (Primera, Segunda…). Necesaria para que exista descenso/ascenso. |
| **Jornada** | Ronda en la que cada equipo juega (como máximo) un partido. |
| **Partido** | Encuentro entre dos equipos en una cancha, fecha y hora. |
| **Liguilla (Playoffs)** | Fase eliminatoria: cuartos, semifinal, final y tercer lugar. |
| **Plantel (Roster)** | Jugadores inscritos en un equipo para una temporada. |
| **Cédula arbitral** | Acta oficial del partido: alineaciones, goles, tarjetas, firma. |

> **Sugerencia importante:** separar **Liga** de **Temporada**. Así se conserva el historial (campeones, goleadores históricos) y cada torneo nuevo arranca limpio sin duplicar la configuración.

---

## 3. Roles y permisos

### 3.1 Roles solicitados
| Rol | Alcance | Permisos |
|---|---|---|
| **Administrador** | Instancia | Todo dentro de la instancia del dueño: sedes, canchas, ligas, temporadas, calendario, equipos, usuarios, resultados, sanciones, configuración. |
| **Árbitro** | Partidos asignados | Ver sus partidos, iniciar/finalizar partido, registrar goles, tarjetas, cambios y estadísticas, capturar cédula. |
| **Director Técnico (DT)** | Sus equipos | Editar datos del equipo, invitar/dar de baja jugadores (según reglas de la liga), registrar alineación y formación, ver estadísticas. |
| **Jugador** | Su perfil | Editar su perfil, foto y datos; ver sus equipos, partidos y estadísticas. |

### 3.2 Roles adicionales sugeridos
| Rol | Motivo |
|---|---|
| **Soporte (proveedor)** | Tú como proveedor del sistema: cuenta técnica en cada instancia para soporte y activar paquetes. No la ve el dueño como usuario normal. |
| **Asistente / Capturista** | Persona del dueño que solo captura resultados o cobra inscripciones, sin acceso a la configuración. |
| **Delegado / Auxiliar de equipo** | Ayuda al DT a gestionar el equipo (muy común en ligas amateur). |
| **Público / Aficionado** | Sin cuenta: ve tablas, calendario, resultados en vivo y estadísticas públicas. |

### 3.3 Reglas del modelo de roles
- Una persona puede tener **varios roles a la vez** (ej. jugador en una liga y DT en otra, o árbitro y jugador).
- Los roles se asignan **por contexto**: Administrador → instancia; DT → equipo; Árbitro → instancia (y se le asignan partidos); Jugador → plantel de un equipo.
- Toda acción sensible (editar un resultado cerrado, aplicar una sanción, dar de baja a un jugador) queda en una **bitácora de auditoría** con quién, cuándo y qué cambió.

### 3.4 Matriz de permisos (resumen)
| Acción | Admin | Árbitro | DT | Jugador | Público |
|---|:-:|:-:|:-:|:-:|:-:|
| Crear sedes/canchas/ligas | ✅ | ❌ | ❌ | ❌ | ❌ |
| Generar/editar calendario | ✅ | ❌ | ❌ | ❌ | ❌ |
| Registrar resultado en vivo | ✅ | ✅ (asignados) | ❌ | ❌ | ❌ |
| Editar resultado ya cerrado | ✅ | ❌ | ❌ | ❌ | ❌ |
| Gestionar plantel | ✅ | ❌ | ✅ (su equipo) | ❌ | ❌ |
| Registrar alineación/formación | ✅ | ✅ (en cédula) | ✅ | ❌ | ❌ |
| Editar perfil propio | ✅ | ✅ | ✅ | ✅ | ❌ |
| Ver tablas/calendario/estadísticas | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 4. Módulos funcionales

### 4.1 Configuración de la instancia
- [ ] Datos del dueño: nombre comercial, logo, colores, contacto, redes sociales, zona horaria, moneda.
- [ ] Asistente de configuración inicial ("primer arranque"): crea el primer Administrador y la marca.
- [ ] Invitar administradores.
- [ ] Paquete contratado y módulos activos (feature flags definidos por variables de entorno o una tabla de configuración).
- [ ] Página pública de inicio con las ligas activas del dueño.

### 4.2 Sedes y canchas
**Sede**
- [ ] Nombre, dirección, ubicación en mapa (lat/lng, Google Maps / Mapbox), botón "Cómo llegar".
- [ ] Fotos, teléfono, horario de operación, servicios (estacionamiento, vestidores, baños, iluminación).

**Cancha**
- [ ] Nombre ("Cancha 1", "Cancha Norte"), sede a la que pertenece.
- [ ] Superficie: cemento, pasto sintético, pasto natural, duela (configurable).
- [ ] Modalidades compatibles: 5v5, 6v6, 7v7, 9v9, 11v11 (una cancha puede servir para varias).
- [ ] Medidas, iluminación (sí/no), techada (sí/no).
- [ ] Galería de fotos.
- [ ] **Bloqueos de disponibilidad**: mantenimiento, eventos, días festivos.
- [ ] Vista de **ocupación** por día/semana (qué liga usa qué cancha y a qué hora).

### 4.3 Ligas y temporadas
**Configuración de la liga**
- [ ] Nombre, logo, descripción, categoría (libre, veteranos, femenil, varonil, mixto, infantil + rango de edad).
- [ ] Modalidad: 5v5, 6v6, 7v7, 9v9, 11v11 (define jugadores en cancha).
- [ ] Superficie y canchas/sedes permitidas.
- [ ] Divisiones (opcional).

**Configuración de la temporada**
- [ ] Fechas de inicio y fin estimadas.
- [ ] Número de cupos (equipos máximos).
- [ ] Formato de fase regular: **una vuelta** (todos contra todos) o **ida y vuelta**.
- [ ] Formato final:
  - Campeón = 1er lugar de la tabla, **o**
  - Liguilla con N clasificados (2, 4, 8, 16) → cuartos, semifinal, final y partido por tercer lugar (opcional).
- [ ] Reglas de liguilla: partido único o ida y vuelta por ronda; criterio de desempate (gol de visitante, mejor posición en tabla, tiempos extra, penales).
- [ ] Descenso: 0, 1, 2 o 3 equipos (y ascenso si hay divisiones).
- [ ] Sistema de puntos configurable: victoria (3), empate (1), derrota (0), **punto extra por penales en empate** (común en fútbol 7), puntos por no presentarse (forfeit).
- [ ] Criterios de desempate en tabla (orden configurable): puntos → diferencia de goles → goles a favor → enfrentamiento directo → fair play → sorteo.
- [ ] Reglas de partido: duración de tiempos, número de cambios (ilimitados o fijos), cambios con reingreso, mínimo de jugadores para iniciar, tolerancia de espera.
- [ ] Reglas de plantel: mínimo/máximo de jugadores, fecha límite de inscripción y de altas/bajas.
- [ ] Reglas disciplinarias: tarjetas amarillas acumuladas que suspenden, partidos de suspensión por roja, tarjeta azul (opcional, para fútbol rápido).
- [ ] **Días y horarios de juego** (ver 4.4).

### 4.4 Días, horarios y slots de juego
Debe soportar todos los casos descritos:

| Caso | Configuración |
|---|---|
| Una jornada repartida de lunes a viernes, 2 o 4 partidos diarios | Días: L–V; partidos por día: 2 o 4 |
| Jornada completa en sábado | Días: S; todos los partidos el mismo día |
| Jornada completa en domingo | Días: D |
| Jornada repartida en lunes y viernes | Días: L, V |

**Configuración propuesta (por temporada):**
- [ ] Días de juego de la semana (multiselección).
- [ ] Por cada día: hora del primer partido, duración del slot (partido + descanso + limpieza), número de slots.
- [ ] Canchas asignadas por día (ej. lunes: Cancha 1 y 2; viernes: Cancha 3).
- [ ] Cuántos días dura una jornada (1 día, 1 semana, etc.).
- [ ] Fechas excluidas (festivos, vacaciones).
- [ ] Preferencias opcionales por equipo (ej. "no antes de las 8 pm"), tratadas como restricciones suaves.

### 4.5 Equipos
- [ ] Nombre, escudo, colores de uniforme (local/visita), DT y delegados.
- [ ] Inscripción en una temporada (ocupa un cupo).
- [ ] **Vista del equipo**:
  - Plantel con foto, número, posición y estado (activo, suspendido, lesionado).
  - Estadísticas del equipo: PJ, PG, PE, PP, GF, GC, DG, puntos, racha.
  - Formación habitual y alineación del próximo partido (editor visual de cancha).
  - Últimos resultados (forma: G-E-P de los últimos 5) y próximos partidos.
  - Goleadores y tarjetas del equipo.
  - Historial por temporada (títulos, posiciones finales).
- [ ] Un DT puede tener 1..N equipos en distintas ligas; un selector le permite cambiar de equipo.

### 4.6 Jugadores
- [ ] Perfil único dentro de la instancia (una cuenta para todas las ligas del dueño): nombre, foto, fecha de nacimiento, posición preferida, pierna hábil, número preferido, contacto.
- [ ] Participación en 1..N equipos de **ligas distintas**.
- [ ] **Bloqueo: no puede estar en dos equipos de la misma liga/temporada** (ver 5.1).
- [ ] Estadísticas por partido, por temporada, por liga y totales de carrera.
- [ ] Alta por invitación del DT (link o WhatsApp) o por el administrador.
- [ ] Verificación de identidad: foto obligatoria e identificación opcional (evita "colados" o suplantaciones).

### 4.7 Calendario y partidos
- [ ] Generación automática del calendario (ver sección 7).
- [ ] Edición manual: arrastrar un partido a otro slot o cancha, con validación de conflictos.
- [ ] Reprogramación de partidos (lluvia, cancha no disponible) con historial de cambios y notificación a los equipos.
- [ ] Asignación de árbitros por partido (manual o automática según disponibilidad).
- [ ] Estados del partido: `Programado → En juego (1T, Medio tiempo, 2T, Tiempo extra, Penales) → Finalizado → Validado`; además `Suspendido`, `Reprogramado`, `Forfeit (no presentado)`, `Cancelado`.
- [ ] Vista por jornada, por día, por cancha y por equipo.
- [ ] Exportar o compartir el calendario (imagen para WhatsApp, PDF, suscripción iCal/Google Calendar).

### 4.8 Resultados y estadísticas en tiempo real
**App del árbitro (prioridad de UX)**
- [ ] Pantalla de "Mis partidos de hoy".
- [ ] Pase de lista o check-in de jugadores con foto (confirma quién juega).
- [ ] Botón grande de **Iniciar / Medio tiempo / Reanudar / Finalizar** con cronómetro.
- [ ] Registro de evento en máximo 2 toques: `[Gol | Amarilla | Roja | Cambio | Autogol | Penal]` → tocar el jugador por su foto o número.
- [ ] Botón **deshacer** del último evento.
- [ ] **Dos modos**: en vivo (evento por evento con minuto) o **captura rápida al final** (marcador + goleadores + tarjetas en una sola pantalla).
- [ ] **Funciona sin internet** (PWA offline): guarda localmente y sincroniza cuando vuelve la señal. Las canchas suelen tener mala señal.
- [ ] Observaciones del árbitro e incidencias (riñas, abandono).
- [ ] Firma digital de capitanes o del árbitro al cerrar la cédula.

**Para el público**
- [ ] Marcador en vivo con línea de tiempo de eventos.
- [ ] Página "En vivo ahora" con todos los partidos en curso del dueño.
- [ ] La tabla de posiciones se actualiza en tiempo real ("tabla en vivo").

**Estadísticas**
- [ ] Individuales: goles, asistencias (opcional), tarjetas, partidos jugados, MVP del partido.
- [ ] Porteros: goles recibidos, porterías en cero.
- [ ] Equipo: ofensiva, defensiva, fair play.
- [ ] Rankings por temporada: goleo individual, tabla de fair play, portero menos goleado.

### 4.9 Tabla de posiciones
- [ ] Tabla general: Pos, Equipo, PJ, PG, PE, PP, GF, GC, DG, Pts y forma (últimos 5).
- [ ] **Tabla jornada a jornada**: selector de jornada para ver cómo estaba la tabla en esa fecha, y gráfica de evolución de posiciones.
- [ ] Zonas marcadas por color: clasificación a liguilla (ej. 1–8), descenso (últimos 1, 2 o 3, según configuración).
- [ ] Criterios de desempate visibles ("¿por qué está arriba?").
- [ ] Ajustes manuales del administrador (ej. resta de puntos por sanción) con motivo registrado.

### 4.10 Liguilla (playoffs)
- [ ] Generación automática al cerrar la fase regular, según los clasificados.
- [ ] Cruces estándar por siembra: 1v8, 2v7, 3v6, 4v5; reacomodo opcional en semifinales (el mejor contra el peor clasificado restante).
- [ ] Partido único o ida y vuelta; desempate configurable.
- [ ] Bracket visual (cuadro de eliminación).
- [ ] Resultado final: **Campeón, Subcampeón, Tercer lugar**.
- [ ] Salón de la fama de la liga (campeones por temporada).

### 4.11 Disciplina y sanciones
- [ ] Suspensiones automáticas por acumulación de amarillas o por roja.
- [ ] Sanciones manuales (partidos de castigo, multa, expulsión de la liga).
- [ ] **Bloqueo automático**: un jugador suspendido no aparece como elegible en la cédula del árbitro.
- [ ] Historial disciplinario por jugador y equipo.

### 4.12 Perfiles y vistas
- [ ] Perfil propio para cada usuario (foto, datos, roles, equipos).
- [ ] Panel ("Dashboard") según el rol:
  - **Admin**: partidos de hoy, en vivo, pendientes de captura, cupos disponibles, pagos pendientes.
  - **Árbitro**: mis partidos de hoy y de la semana.
  - **DT**: mis equipos, próximo partido, jugadores suspendidos, alineación pendiente.
  - **Jugador**: mis próximos partidos (en todas mis ligas), mis estadísticas.
- [ ] Vistas compartidas: Ligas, Jornadas, Calendario, Tablas, Estadísticas, Equipos, Jugadores, Sedes.

### 4.13 Notificaciones
- [ ] Recordatorio de partido (24 h y 2 h antes).
- [ ] Cambio de horario o cancha.
- [ ] Resultado final y suspensiones.
- [ ] Canales: notificación push (PWA), correo y **WhatsApp** (canal más usado en ligas amateur en México).

### 4.14 Pagos y finanzas (sugerido)
- [ ] Cuota de inscripción por equipo y temporada.
- [ ] Cuota de arbitraje por partido.
- [ ] Multas por sanciones.
- [ ] Estado de cuenta por equipo; bloqueo opcional para jugar si hay adeudo.
- [ ] Pagos en línea (Mercado Pago / Stripe / OXXO / transferencia SPEI) o registro manual de pagos en efectivo.
- [ ] Reporte de ingresos por liga y por temporada.
- [ ] Pago de honorarios a árbitros.

---

## 5. Reglas de negocio críticas

### 5.1 Un jugador no puede estar en dos equipos de la misma liga
- Restricción a nivel base de datos: `UNIQUE (jugador_id, temporada_id)` en la tabla de plantel.
- Si la liga tiene divisiones, la regla aplica a toda la liga (todas sus divisiones) en la misma temporada.
- Al intentar inscribirlo, mostrar: *"Juan Pérez ya está inscrito en Tigres FC en esta liga."*
- Transferencia dentro de la misma liga: solo el administrador, dentro de la ventana permitida, con baja del equipo anterior.

### 5.2 Conflictos de calendario
- Una cancha no puede tener dos partidos en el mismo horario.
- Un equipo no puede jugar dos partidos en la misma jornada.
- **Aviso (no bloqueo)**: un jugador o DT con equipos en distintas ligas que juegan a la misma hora. El aviso es más útil cuando los partidos están en sedes diferentes.
- Un árbitro no puede tener dos partidos traslapados.

### 5.3 Número impar de equipos
- Se agrega un "descanso" (BYE) por jornada: un equipo descansa cada jornada.
- Configurable: el descanso no suma puntos, o suma puntos (algunas ligas lo hacen).

### 5.4 No presentación (forfeit)
- Marcador configurable (ej. 3–0 o 2–0) y resta de puntos opcional.
- N forfeits acumulados → baja del equipo (configurable).

### 5.5 Integridad de resultados
- Un resultado `Finalizado` puede corregirlo el árbitro durante X minutos; después solo el administrador.
- Un resultado `Validado` solo lo cambia el administrador, con motivo y registro en la bitácora.
- Recalcular automáticamente la tabla, las estadísticas y las suspensiones cuando cambia un resultado.

### 5.6 Cupos
- La temporada no acepta más equipos que los cupos definidos.
- Lista de espera opcional.
- No se puede generar el calendario hasta cerrar las inscripciones (o el administrador confirma).

---

## 6. Modelo de datos (borrador)

> Cada instancia tiene su propia base de datos, así que **ninguna tabla necesita `organizacion_id`**.

```
ConfiguracionInstancia (nombre_comercial, logo, colores, zona_horaria, moneda,
                        paquete, modulos_activos JSON)        -- una sola fila
Usuario (id, email, telefono, nombre, foto, fecha_nac)
RolUsuario (usuario_id, rol)                                  -- admin, árbitro, asistente, soporte

Sede (id, nombre, direccion, lat, lng, fotos[], servicios)
Cancha (id, sede_id, nombre, superficie, modalidades[], iluminacion, techada, fotos[])
BloqueoCancha (cancha_id, inicio, fin, motivo)

Liga (id, nombre, modalidad, categoria, logo)
Division (id, liga_id, nombre, nivel)
Temporada (id, liga_id, division_id?, nombre, inicio, fin, cupos,
           formato_regular[una_vuelta|ida_vuelta],
           formato_final[tabla|liguilla], clasificados, tercer_lugar,
           descensos, config_puntos JSON, config_desempate JSON,
           config_partido JSON, config_disciplina JSON, estado)
HorarioTemporada (temporada_id, dia_semana, hora_inicio, duracion_slot, num_slots, canchas[])
FechaExcluida (temporada_id, fecha, motivo)

Equipo (id, nombre, escudo, colores)
EquipoTemporada (equipo_id, temporada_id, estado_pago, grupo?)    -- inscripción, ocupa cupo
StaffEquipo (equipo_id, usuario_id, rol[dt|delegado])
Plantel (jugador_id, equipo_temporada_id, temporada_id, numero, posicion, estado)
         UNIQUE(jugador_id, temporada_id)

Jornada (id, temporada_id, numero, fase[regular|cuartos|semi|final|tercer])
Partido (id, jornada_id, local_id, visita_id, cancha_id, fecha_hora,
         estado, goles_local, goles_visita, penales_local, penales_visita,
         ganador_forfeit?, serie_id?)
ArbitroPartido (partido_id, usuario_id, rol[central|asistente])
Alineacion (partido_id, equipo_id, jugador_id, titular, numero, formacion)
EventoPartido (id, partido_id, tipo[gol|autogol|penal|amarilla|roja|azul|cambio|mvp],
               minuto, jugador_id, jugador_rel_id?, equipo_id, creado_por, sync_id)
Sancion (id, jugador_id|equipo_id, temporada_id, tipo, partidos, motivo, origen_evento_id?)
AjusteTabla (temporada_id, equipo_id, puntos, motivo)
Pago (id, equipo_temporada_id, concepto, monto, estado, metodo)
Auditoria (id, usuario_id, entidad, entidad_id, accion, antes JSON, despues JSON, fecha)
```

> **Tabla jornada a jornada:** se calcula a partir de los partidos hasta la jornada N. Para mejorar el rendimiento, guardar una foto (`SnapshotTabla`) al cerrar cada jornada.

---

## 7. Motor de calendario (generación de jornadas)

### 7.1 Emparejamientos
- **Todos contra todos**: algoritmo de rotación (método de Berger / *circle method*). Con N equipos → N−1 jornadas (N par) o N jornadas con descanso (N impar).
- **Ida y vuelta**: se repite la vuelta invirtiendo local y visitante → 2(N−1) jornadas.
- Alternar local/visitante para que ningún equipo encadene muchos partidos de local seguidos.

### 7.2 Asignación de slots (cancha + fecha + hora)
1. Generar todos los slots disponibles de la temporada a partir de `HorarioTemporada`, quitando fechas excluidas y bloqueos de cancha.
2. Agrupar los slots por jornada (según cuántos días dura una jornada).
3. Asignar los partidos de cada jornada a sus slots respetando las restricciones duras: cancha libre y equipo con un partido por jornada.
4. Optimizar las restricciones suaves: rotar horarios para que nadie juegue siempre a la misma hora, respetar preferencias de equipos, evitar choques de jugadores o DT en varias ligas.
5. Mostrar una vista previa → el administrador ajusta manualmente → publica.

### 7.3 Validación de capacidad
Antes de generar, calcular y avisar:
- `partidos_por_jornada = floor(N / 2)`
- `slots_por_jornada = Σ (num_slots × canchas)` de los días de la jornada
- Si `slots_por_jornada < partidos_por_jornada` → error: *"Faltan X slots: agrega una cancha, un día u horarios."*

---

## 8. Arquitectura y stack sugerido

| Capa | Recomendación | Motivo |
|---|---|---|
El stack está pensado para **autohospedarse** en un servidor por dueño, sin depender de servicios compartidos entre clientes.

| Capa | Recomendación | Motivo |
|---|---|---|
| Frontend | **Next.js (React) + TypeScript** | SSR para páginas públicas con buen SEO, un solo código para todos los dispositivos |
| UI | **Tailwind CSS + shadcn/ui** | Responsive rápido y componentes accesibles |
| App árbitro | **PWA** (instalable, offline con IndexedDB + cola de sincronización) | Sin pasar por tiendas de apps; funciona con mala señal |
| Backend | **NestJS (Node + TypeScript)** como API separada | Separa frontend y backend como lo pediste; el mismo lenguaje en ambos lados |
| Base de datos | **PostgreSQL** en contenedor, una base por instancia | Relacional y con restricciones fuertes |
| ORM | Prisma o Drizzle | Tipado y migraciones automáticas al desplegar |
| Tiempo real | **Socket.IO** en el backend (con Redis si se necesita escalar) | Marcadores y tablas en vivo sin servicios externos de pago |
| Autenticación | Propia en el backend (JWT + refresh token) o Better Auth: correo, Google, **teléfono (OTP por SMS/WhatsApp)** | Cada instancia gestiona sus usuarios |
| Archivos | **Volumen del servidor** por defecto (se respalda con la base), o un bucket S3 compatible por dueño (Cloudflare R2, Backblaze B2). *MinIO dejó de publicar imágenes comunitarias en 2025.* | Fotos de canchas, jugadores y escudos, con compresión de imágenes |
| Mapas | Google Maps o Mapbox (una API key por instancia) | Ubicación de sedes |
| Pagos | Mercado Pago + Stripe (credenciales del dueño en su instancia) | El dinero llega directo a la cuenta del dueño |
| Notificaciones | Web Push, correo (Resend / SMTP), WhatsApp Business API | Recordatorios y avisos |
| Proxy y HTTPS | **Caddy** o Traefik | Certificados SSL automáticos por dominio |
| Contenedores | **Docker + Docker Compose** | Toda la instancia se levanta con un solo comando |
| Servidor | VPS por dueño: Hetzner, DigitalOcean, Linode o AWS Lightsail | Barato (aprox. USD 6–25 al mes) y suficiente para una o varias ligas |
| Monitoreo | Sentry (errores), Uptime Kuma o Better Stack (disponibilidad), Grafana (opcional) | Vigilar todas las instancias desde un solo panel |

### 8.1 Arquitectura de una instancia

```
                  Internet
                     │
          ┌──────────▼──────────┐
          │  Caddy (HTTPS)      │  lastkt.kaibilfootball.com
          └───┬─────────────┬───┘
              │             │
     ┌────────▼───┐   ┌─────▼────────────┐
     │ Frontend   │   │ Backend (API +   │
     │ Next.js    │──▶│ Socket.IO)       │
     └────────────┘   └──┬──────────┬────┘
                         │          │
                ┌────────▼──┐  ┌────▼─────┐
                │PostgreSQL │  │  MinIO   │  (fotos)
                └───────────┘  └──────────┘
          + Redis (opcional) + tarea de respaldos
```

- Todo corre en un `docker-compose.yml` con un archivo `.env` propio del dueño.
- Las migraciones de base de datos se ejecutan automáticamente al arrancar una nueva versión.
- Los usuarios y permisos viven en la base de la instancia (`RolUsuario`, `StaffEquipo`, `Plantel`).

### 8.2 Operación de N instancias (clave para escalar el negocio)
Con un servidor por dueño, **el reto no es el código sino operar muchas instancias**. Hay que automatizarlo desde el día uno:

1. **Un repositorio, una imagen.** CI/CD (GitHub Actions) construye imágenes Docker versionadas (`kaibil-frontend:1.4.0`, `kaibil-backend:1.4.0`) y las publica en un registro (GitHub Container Registry).
2. **Alta de un dueño nuevo con un script** (o Ansible / Terraform):
   - crea el VPS, instala Docker y configura el firewall;
   - genera el `.env` (secretos, dominio, marca, paquete);
   - configura el DNS del subdominio;
   - levanta el `docker-compose` y crea el primer Administrador.
   - **Meta:** un dueño nuevo listo en menos de 30 minutos.
3. **Inventario de clientes**: un archivo o panel interno con cada instancia, su dominio, IP, versión instalada, paquete y fecha de pago.
4. **Actualizaciones controladas**: desplegar primero en tu instancia de pruebas (staging), luego en un dueño piloto y después en el resto. Siempre debe ser posible regresar a la versión anterior (rollback).
5. **Respaldos por instancia**: copia diaria de PostgreSQL y fotos a un almacenamiento externo (S3 / R2 / Backblaze), con retención de 30 días y **prueba de restauración** periódica.
6. **Monitoreo centralizado**: todas las instancias reportan errores a un solo Sentry y su disponibilidad a un solo panel, con alertas a tu correo o WhatsApp.
7. **Secretos**: cada instancia tiene contraseñas y llaves propias, nunca compartidas entre dueños.
8. **Recursos compartidos solo para ti**: el registro de imágenes, el monitoreo y los respaldos son tuyos; los datos de los dueños nunca se cruzan.

> **Opción de ahorro:** si al inicio un dueño es pequeño, puedes correr varias instancias en un mismo VPS, cada una con su propio `docker-compose`, base de datos y dominio. Siguen aisladas a nivel de datos, y luego mueves a su propio servidor al dueño que crezca. Las instancias deben ser fáciles de mover entre servidores.

### 8.3 Diseño responsive
- **Mobile-first**: la mayoría de jugadores, DT y árbitros usarán el celular.
- Tablet: vista ideal para el árbitro o el capturista en la cancha.
- Escritorio: configuración pesada del administrador (calendario, canchas, reportes).
- Modo oscuro y alto contraste para uso al aire libre bajo el sol.

---

## 9. Roadmap por fases

### Fase 0 — Descubrimiento y diseño (2–3 semanas)
- [ ] Validar este documento con 2–3 dueños de liga (Las TKT como piloto).
- [x] Resolver las [preguntas abiertas](#11-decisiones-antes-preguntas-abiertas) que definen el esquema.
- [ ] Prototipos en Figma: app del árbitro, tabla, calendario, vista de equipo.
- [ ] Identidad visual de KaibilFootball.
- [ ] Definir el stack y crear el repositorio, CI/CD y ambientes (dev / staging / prod).
- [ ] `docker-compose.yml` de una instancia completa (frontend, backend, PostgreSQL, MinIO, Caddy).
- [ ] Script de alta de instancia y de respaldos (versión inicial).

### Fase 1 — MVP núcleo (6–8 semanas)
Objetivo: que Las TKT opere una temporada real.
- [ ] Autenticación y perfiles.
- [ ] Configuración de la instancia (marca, asistente de primer arranque), roles (Admin, Árbitro, DT, Jugador) y permisos.
- [ ] Sedes y canchas (con fotos y mapa).
- [ ] Ligas y temporadas con toda su configuración.
- [ ] Equipos, planteles e invitaciones; regla de un jugador por liga.
- [ ] Generación de calendario (una vuelta / ida y vuelta) con slots, canchas y validación de capacidad.
- [ ] Edición manual del calendario y detección de conflictos.
- [ ] Captura de resultados al final del partido (modo rápido).
- [ ] Tabla de posiciones con desempates y zonas de clasificación y descenso.
- [ ] Páginas públicas: calendario, resultados, tabla.
- [ ] Diseño responsive en las tres resoluciones.
- [ ] Instancia de Las TKT desplegada en su propio servidor, con respaldos diarios y monitoreo.

### Fase 2 — Partido en vivo y estadísticas (4–6 semanas)
- [ ] App del árbitro como PWA con modo en vivo y cronómetro.
- [ ] Modo offline y sincronización.
- [ ] Check-in de jugadores con foto.
- [ ] Eventos: goles, tarjetas, cambios, MVP.
- [ ] Marcador y tabla en tiempo real para el público.
- [ ] Estadísticas individuales y de equipo, rankings de goleo y fair play.
- [ ] Tabla jornada a jornada y gráfica de evolución.
- [ ] Disciplina: suspensiones automáticas y bloqueo en la cédula.
- [ ] Bitácora de auditoría.

### Fase 3 — Liguilla y vista de equipo completa (3–4 semanas)
- [ ] Generación de liguilla y bracket visual.
- [ ] Partido único o ida y vuelta, penales y tiempos extra.
- [ ] Campeón, subcampeón y tercer lugar; salón de la fama.
- [ ] Descenso y ascenso entre divisiones al cerrar la temporada.
- [ ] Editor visual de formación y alineación del DT.
- [ ] Vista completa del equipo e historial por temporada.

### Fase 4 — Monetización y comunicación (4–6 semanas)
- [ ] Paquetes (Básico / Pro / Premium) activables por configuración de la instancia.
- [ ] Panel interno del proveedor: inventario de instancias, versión, estado, paquete y pagos de mensualidad.
- [ ] Alta de instancia totalmente automatizada y actualización en lote con rollback.
- [ ] Pagos de inscripción, arbitraje y multas; estado de cuenta por equipo.
- [ ] Notificaciones push, correo y WhatsApp.
- [ ] Personalización de marca y dominio propio por instancia.
- [ ] Exportar a PDF o imagen (cédula, calendario, tabla) para compartir en redes.

### Fase 5 — Crecimiento (continuo)
- [ ] Asignación automática de árbitros y pago de honorarios.
- [ ] Reportes y analítica para dueños (ocupación de canchas, ingresos, retención de equipos).
- [ ] Renta de canchas sueltas (aprovechar slots vacíos).
- [ ] Apps nativas (si la PWA no basta).
- [ ] Multi-idioma (inglés) para expandirse a otros mercados.
- [ ] Funciones con IA (ver 10.3).

---

## 10. Sugerencias adicionales

### 10.1 Producto
1. **Separar Liga y Temporada.** Conserva el historial y permite clonar la configuración del torneo anterior con un clic.
2. **"Clonar temporada"**: copia la configuración, los horarios y opcionalmente los equipos inscritos.
3. **Inscripción en línea de equipos**: el DT llena un formulario público, paga y queda en revisión del administrador.
4. **Carnet digital del jugador** con código QR: el árbitro lo escanea para el check-in y así se evita la suplantación.
5. **Compartir en redes**: imágenes automáticas de resultado final, tabla y goleadores, listas para WhatsApp e Instagram. Le da difusión gratis a cada liga y a tu plataforma.
6. **Página "Mis partidos"** para jugadores y DT con varios equipos: una sola agenda que junta todas sus ligas.
7. **Reglas de la liga** como documento visible para todos (reglamento en PDF o texto).
8. **Protección de menores**: en ligas infantiles, datos visibles solo para el tutor y el administrador, y consentimiento del tutor (Ley Federal de Protección de Datos Personales, LFPDPPP).
9. **Aviso de privacidad y términos** desde el MVP; manejas datos personales y fotos.

### 10.2 Técnicas
1. **El árbitro es el usuario más crítico**: si su app es lenta o falla sin señal, se pierde la confianza. Priorizar offline y UX de pocos toques.
2. **Los eventos son la fuente de verdad**: el marcador y las estadísticas se derivan de `EventoPartido`. En la captura rápida, se crean eventos sin minuto.
3. **Recalcular de forma idempotente**: tabla, estadísticas y suspensiones se recalculan desde cero al cambiar un resultado. Así se evitan inconsistencias.
4. **Zona horaria por instancia**, guardando las fechas en UTC.
5. **Pruebas automáticas** del motor de calendario y de los desempates. Son las partes con más casos límite.
6. **Respaldos diarios** y entornos separados antes de tener clientes reales.
7. **Nada específico de un dueño en el código.** Todo lo que cambie entre dueños (marca, dominio, paquete, llaves de pago o mapas) va en configuración. Si aparece un `if (dueño == "Las TKT")`, se rompe el modelo de una sola imagen para todos.
8. **Compatibilidad de migraciones**: todas las instancias deben poder actualizarse desde cualquier versión anterior soportada, porque no todas se actualizan el mismo día.

### 10.3 Ideas con IA
- Generador de calendario optimizado que explique por qué asignó cada horario.
- Crónica automática del partido a partir de los eventos ("Tigres remontó en el 2T con doblete de Pérez…").
- Asistente para el administrador: *"Mueve todos los partidos del sábado a domingo por lluvia"*.
- Reconocimiento de la cédula en papel: foto de la hoja → captura automática del resultado.

---

## 11. Decisiones (antes "Preguntas abiertas")

Respondidas el 2026-11-10.

| # | Tema | Decisión |
|---|---|---|
| 1 | Equipo entre temporadas | **Conserva su identidad** (nombre, escudo, historial). Se inscribe a cada temporada (`EquipoTemporada`). |
| 2 | Descenso y divisiones | **Una liga = una división.** Otra división es otra liga. El descenso es **opcional y configurable** por temporada (0 a N equipos); la liga puede indicar a qué liga descienden sus últimos lugares y de cuál ascienden. |
| 3 | Liguilla | **Configurable por temporada.** Formato de serie: partido único o **mejor de 3** (avanza quien gane 2). Desempate de un partido empatado: **penales**, **shootouts** o **mejor posición en la tabla**. |
| 4 | Punto extra por penales en empate (fase regular) | **Configurable** por temporada. |
| 5 | Inscripción de jugadores | El **DT invita**, el **administrador valida**. Fecha límite de altas y bajas configurable. |
| 8 | Estadísticas | Goles y tarjetas siempre; **asistencias (pases de gol) opcionales** por liga. Además, **mínimo de partidos asistidos** (pase de lista) en fase regular para poder jugar la liguilla, configurable por temporada (0 = sin mínimo). |
| 9 | Tarjetas | Por defecto **amarilla y roja**. La **tarjeta azul** (expulsión temporal) se activa por liga, con sus minutos configurables. |
| 10 | Público | Tablas y resultados **públicos por defecto**; cada dueño puede ocultarlos. |
| 11 | Grupos en fase regular | **No** se usan. |

Pendientes (no afectan el esquema; se resuelven antes del primer despliegue):

6. **Árbitros:** ¿se les paga por partido dentro del sistema?
7. **Pagos:** ¿cobro en línea desde el inicio o solo registro manual? (La demo ya tiene registro manual.)
12. **Nombre de la marca:** ¿"KaibilFootball" es el nombre comercial final?
13. **Servidor:** ¿tú contratas y administras el servidor de cada dueño, o el dueño lo paga y tú solo lo instalas?
14. **Dominio:** ¿subdominio tuyo (`lastkt.kaibilfootball.com`) o dominio propio del dueño?

---

## 12. Casos de prueba de referencia

### 12.1 Caso "Las TKT"
- 1 sede, 4 canchas.
- 2 ligas por día: Liga A usa las canchas 1 y 2; Liga B usa las canchas 3 y 4.
- 4 partidos por cancha al día → 8 partidos por liga → **16 partidos diarios**.
- Con jornada de 1 día, cada liga admite hasta **16 equipos** (8 partidos por jornada).
- **Esperado:** el motor genera el calendario sin choques de cancha, y la vista de ocupación muestra los 16 slots llenos.

### 12.2 Liga de lunes a viernes
- 10 equipos → 5 partidos por jornada; L–V con 1 cancha y 1 slot diario = 5 slots.
- **Esperado:** cada jornada ocupa una semana completa, con un partido por día.

### 12.3 Liga 11v11 en varias sedes
- Partidos en canchas de sedes distintas el mismo domingo.
- **Esperado:** cada partido muestra su sede con mapa y botón "Cómo llegar".

### 12.4 Jugador en varias ligas
- Juan está en Tigres (Liga A) y en Leones (Liga B), ambos el sábado a las 10:00 en sedes distintas.
- **Esperado:** permitido, con aviso de conflicto al administrador y a Juan.
- Si se intenta inscribir a Juan en Pumas (Liga A) → **bloqueado**.

### 12.5 Número impar de equipos
- 9 equipos, una vuelta → 9 jornadas, y cada equipo descansa una vez.

### 12.6 Cambio de resultado
- El administrador corrige un 2–1 a 2–2 en la jornada 3.
- **Esperado:** se recalculan la tabla de la jornada 3 en adelante, las estadísticas y las suspensiones, y el cambio queda en la bitácora.
