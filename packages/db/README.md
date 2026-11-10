# @kaibil/db

Esquema de PostgreSQL con Drizzle, migraciones y pruebas de restricciones.

```bash
pnpm db:up                               # PostgreSQL 18 local en el puerto 5433 (infra/compose/dev.yml)
pnpm db:migrate                          # aplica migraciones pendientes
pnpm --filter @kaibil/db db:generate     # nueva migración tras cambiar src/schema
pnpm --filter @kaibil/db test            # crea una base desechable, migra y prueba restricciones
```

Reglas:
- Las migraciones solo se agregan; nunca se edita una que ya salió (ROADMAP 10.2.8).
- Los enums salen de `@kaibil/contracts`.
- Las reglas críticas viven en la base, no solo en la API: jugador único por temporada (`rosters_one_team_per_season`),
  cancha sin doble reserva (`matches_field_slot_unique`), una temporada abierta por liga, un DT y un árbitro central, etc.
- Fechas y horas en UTC (`timestamptz`); se muestran en la zona horaria de la instancia.
- Dinero en centavos.

Equivalencias con el modelo del ROADMAP §6: Usuario → `users`, RolUsuario → `user_roles`, Sede → `venues`, Cancha → `fields`,
BloqueoCancha → `field_blocks`, Liga → `leagues`, Temporada → `seasons`, HorarioTemporada → `season_days` + `season_day_fields`,
FechaExcluida → `season_excluded_dates`, Equipo → `teams`, EquipoTemporada → `season_teams`, StaffEquipo → `team_staff`,
Plantel → `rosters` (ficha en `players`), Jornada → `rounds`, Partido → `matches`, serie de liguilla → `playoff_series`,
ArbitroPartido → `match_referees`, Alineacion → `lineups` (incluye pase de lista), EventoPartido → `match_events`,
Sancion → `sanctions`, AjusteTabla → `table_adjustments`, Pago → `payments`, Auditoria → `audit_log`,
SnapshotTabla → `standings_snapshots`. Nuevas: `invites`, `notifications`, `sessions`, `otp_codes`, `files`, `instance_config`.
