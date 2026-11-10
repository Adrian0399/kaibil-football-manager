import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core"
import type { SeasonConfig } from "@kaibil/contracts"
import { createdAt, files, pk, updatedAt, users } from "./core"
import {
  categoryEnum,
  eventTypeEnum,
  footEnum,
  matchPeriodEnum,
  matchStatusEnum,
  modalityEnum,
  paymentConceptEnum,
  paymentMethodEnum,
  paymentStatusEnum,
  phaseEnum,
  playerStatusEnum,
  positionEnum,
  refereeRoleEnum,
  roleEnum,
  sanctionKindEnum,
  seasonStatusEnum,
  seasonTeamStatusEnum,
  staffRoleEnum,
  surfaceEnum,
} from "./enums"

// ---------------------------------------------------------------- sedes y canchas

export const venues = pgTable("venues", {
  id: pk(),
  name: text("name").notNull().unique(),
  address: text("address").notNull(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  phone: text("phone"),
  hours: text("hours").notNull().default(""),
  services: text("services").array().notNull().default(sql`'{}'::text[]`),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const venuePhotos = pgTable(
  "venue_photos",
  {
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    position: smallint("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.venueId, t.fileId] })],
)

export const fields = pgTable(
  "fields",
  {
    id: pk(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    surface: surfaceEnum("surface").notNull(),
    modalities: modalityEnum("modalities").array().notNull(),
    lights: boolean("lights").notNull().default(false),
    roofed: boolean("roofed").notNull().default(false),
    lengthM: smallint("length_m"),
    widthM: smallint("width_m"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [unique("fields_venue_name_unique").on(t.venueId, t.name), check("fields_modalities_not_empty", sql`cardinality(${t.modalities}) > 0`)],
)

export const fieldPhotos = pgTable(
  "field_photos",
  {
    fieldId: uuid("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    position: smallint("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.fieldId, t.fileId] })],
)

/** Bloqueo de una cancha un día completo (mantenimiento, eventos). */
export const fieldBlocks = pgTable(
  "field_blocks",
  {
    id: pk(),
    fieldId: uuid("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [unique("field_blocks_field_date_unique").on(t.fieldId, t.date)],
)

// ---------------------------------------------------------------- ligas y temporadas

/** Decisión 2: una liga es una división. El descenso lleva a otra liga. */
export const leagues = pgTable("leagues", {
  id: pk(),
  name: text("name").notNull().unique(),
  modality: modalityEnum("modality").notNull(),
  category: categoryEnum("category").notNull(),
  description: text("description"),
  logoFileId: uuid("logo_file_id").references(() => files.id, { onDelete: "set null" }),
  venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
  /** Liga a la que bajan los últimos lugares */
  relegatesTo: uuid("relegates_to").references((): AnyPgColumn => leagues.id, { onDelete: "set null" }),
  /** Reglamento visible para todos */
  rules: text("rules"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const seasons = pgTable(
  "seasons",
  {
    id: pk(),
    leagueId: uuid("league_id")
      .notNull()
      .references(() => leagues.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    status: seasonStatusEnum("status").notNull().default("borrador"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    /** Validado con SeasonConfig de @kaibil/contracts */
    config: jsonb("config").$type<SeasonConfig>().notNull(),
    championId: uuid("champion_id").references((): AnyPgColumn => seasonTeams.id, { onDelete: "set null" }),
    runnerUpId: uuid("runner_up_id").references((): AnyPgColumn => seasonTeams.id, { onDelete: "set null" }),
    thirdId: uuid("third_id").references((): AnyPgColumn => seasonTeams.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("seasons_league_name_unique").on(t.leagueId, t.name),
    // Una sola temporada activa por liga
    uniqueIndex("seasons_one_open_per_league").on(t.leagueId).where(sql`${t.status} <> 'cerrada'`),
  ],
)

/** ROADMAP 4.4: horario por día de la semana. */
export const seasonDays = pgTable(
  "season_days",
  {
    id: pk(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    weekday: smallint("weekday").notNull(),
    firstTime: time("first_time").notNull(),
    slotMinutes: smallint("slot_minutes").notNull(),
    slots: smallint("slots").notNull(),
  },
  (t) => [
    check("season_days_weekday", sql`${t.weekday} between 0 and 6`),
    check("season_days_slots", sql`${t.slots} between 1 and 16 and ${t.slotMinutes} between 20 and 240`),
  ],
)

export const seasonDayFields = pgTable(
  "season_day_fields",
  {
    seasonDayId: uuid("season_day_id")
      .notNull()
      .references(() => seasonDays.id, { onDelete: "cascade" }),
    fieldId: uuid("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.seasonDayId, t.fieldId] })],
)

export const seasonExcludedDates = pgTable(
  "season_excluded_dates",
  {
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    reason: text("reason").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.date] })],
)

// ---------------------------------------------------------------- equipos

/** Decisión 1: el equipo conserva su identidad entre temporadas. */
export const teams = pgTable("teams", {
  id: pk(),
  name: text("name").notNull(),
  short: text("short").notNull(),
  primaryColor: text("primary_color").notNull(),
  secondaryColor: text("secondary_color").notNull(),
  awayPrimaryColor: text("away_primary_color"),
  awaySecondaryColor: text("away_secondary_color"),
  crestFileId: uuid("crest_file_id").references(() => files.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const teamStaff = pgTable(
  "team_staff",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: staffRoleEnum("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.userId] }), uniqueIndex("team_staff_one_dt").on(t.teamId).where(sql`${t.role} = 'dt'`)],
)

/** Inscripción de un equipo en una temporada: ocupa un cupo. */
export const seasonTeams = pgTable(
  "season_teams",
  {
    id: pk(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    status: seasonTeamStatusEnum("status").notNull().default("inscrito"),
    /** Nombre con el que juega esta temporada (puede cambiar sin perder historial) */
    displayName: text("display_name"),
    forfeits: smallint("forfeits").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    unique("season_teams_season_team_unique").on(t.seasonId, t.teamId),
    // Permite FK compuestas que garantizan que plantel y partidos sean de la misma temporada
    unique("season_teams_id_season_unique").on(t.id, t.seasonId),
  ],
)

// ---------------------------------------------------------------- jugadores y plantel

/** Ficha del jugador. Puede existir antes de que la persona cree su cuenta (invitación). */
export const players = pgTable("players", {
  id: pk(),
  userId: uuid("user_id")
    .unique()
    .references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  nickname: text("nickname"),
  birthDate: date("birth_date"),
  position: positionEnum("position"),
  foot: footEnum("foot"),
  photoFileId: uuid("photo_file_id").references(() => files.id, { onDelete: "set null" }),
  idDocumentFileId: uuid("id_document_file_id").references(() => files.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * Plantel. ROADMAP 5.1: un jugador no puede estar en dos equipos de la misma liga y temporada.
 * Como una liga tiene una sola temporada abierta, basta con UNIQUE (jugador, temporada) entre altas vigentes.
 */
export const rosters = pgTable(
  "rosters",
  {
    id: pk(),
    seasonTeamId: uuid("season_team_id").notNull(),
    seasonId: uuid("season_id").notNull(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
    number: smallint("number").notNull(),
    position: positionEnum("position"),
    status: playerStatusEnum("status").notNull().default("pendiente"),
    captain: boolean("captain").notNull().default(false),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    /** Baja: la fila se conserva para el historial */
    leftAt: timestamp("left_at", { withTimezone: true }),
    validatedBy: uuid("validated_by").references(() => users.id, { onDelete: "set null" }),
    validatedAt: timestamp("validated_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({ columns: [t.seasonTeamId, t.seasonId], foreignColumns: [seasonTeams.id, seasonTeams.seasonId], name: "rosters_season_team_fk" }).onDelete("cascade"),
    uniqueIndex("rosters_one_team_per_season").on(t.playerId, t.seasonId).where(sql`${t.leftAt} is null`),
    uniqueIndex("rosters_number_per_team").on(t.seasonTeamId, t.number).where(sql`${t.leftAt} is null`),
    uniqueIndex("rosters_one_captain").on(t.seasonTeamId).where(sql`${t.captain} and ${t.leftAt} is null`),
    check("rosters_number_range", sql`${t.number} between 0 and 99`),
  ],
)

export const invites = pgTable(
  "invites",
  {
    code: text("code").primaryKey(),
    name: text("name").notNull(),
    contact: text("contact").notNull(),
    role: roleEnum("role").notNull(),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    /** Ficha creada al invitar (jugadores) */
    playerId: uuid("player_id").references(() => players.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [check("invites_team_required", sql`${t.role} not in ('dt', 'delegado', 'jugador') or ${t.teamId} is not null`)],
)

// ---------------------------------------------------------------- calendario y partidos

export const rounds = pgTable(
  "rounds",
  {
    id: pk(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    number: smallint("number").notNull(),
    phase: phaseEnum("phase").notNull().default("regular"),
    /** Equipo que descansa (número impar) */
    byeSeasonTeamId: uuid("bye_season_team_id").references(() => seasonTeams.id, { onDelete: "set null" }),
  },
  (t) => [unique("rounds_season_number_unique").on(t.seasonId, t.number)],
)

/** Serie de liguilla entre dos equipos (partido único o mejor de 3). */
export const playoffSeries = pgTable(
  "playoff_series",
  {
    id: pk(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    phase: phaseEnum("phase").notNull(),
    /** Posición en el cuadro, de arriba abajo */
    slot: smallint("slot").notNull(),
    betterId: uuid("better_id")
      .notNull()
      .references(() => seasonTeams.id),
    worseId: uuid("worse_id")
      .notNull()
      .references(() => seasonTeams.id),
    winnerId: uuid("winner_id").references(() => seasonTeams.id),
  },
  (t) => [unique("playoff_series_slot_unique").on(t.seasonId, t.phase, t.slot), check("playoff_series_distinct", sql`${t.betterId} <> ${t.worseId}`)],
)

export const matches = pgTable(
  "matches",
  {
    id: pk(),
    seasonId: uuid("season_id").notNull(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    seriesId: uuid("series_id").references(() => playoffSeries.id, { onDelete: "cascade" }),
    seriesGame: smallint("series_game"),
    homeId: uuid("home_id").notNull(),
    awayId: uuid("away_id").notNull(),
    fieldId: uuid("field_id").references(() => fields.id, { onDelete: "restrict" }),
    /** UTC. Se muestra en la zona horaria de la instancia (ROADMAP 10.2). */
    startsAt: timestamp("starts_at", { withTimezone: true }),
    status: matchStatusEnum("status").notNull().default("programado"),
    period: matchPeriodEnum("period").notNull().default("previo"),
    periodStartedAt: timestamp("period_started_at", { withTimezone: true }),
    /** Derivados de los eventos; se guardan para consultas rápidas y se recalculan al cambiar eventos */
    homeGoals: smallint("home_goals").notNull().default(0),
    awayGoals: smallint("away_goals").notNull().default(0),
    homePens: smallint("home_pens"),
    awayPens: smallint("away_pens"),
    /** Equipo que no se presentó */
    forfeitBy: uuid("forfeit_by"),
    notes: text("notes"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    signedBy: uuid("signed_by").references(() => users.id, { onDelete: "set null" }),
    /** Bloqueo optimista: el cliente manda la versión que vio */
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({ columns: [t.homeId, t.seasonId], foreignColumns: [seasonTeams.id, seasonTeams.seasonId], name: "matches_home_fk" }),
    foreignKey({ columns: [t.awayId, t.seasonId], foreignColumns: [seasonTeams.id, seasonTeams.seasonId], name: "matches_away_fk" }),
    check("matches_distinct_teams", sql`${t.homeId} <> ${t.awayId}`),
    check("matches_forfeit_team", sql`${t.forfeitBy} is null or ${t.forfeitBy} in (${t.homeId}, ${t.awayId})`),
    // ROADMAP 5.2: una cancha no puede tener dos partidos a la misma hora
    uniqueIndex("matches_field_slot_unique").on(t.fieldId, t.startsAt).where(sql`${t.status} not in ('cancelado', 'suspendido') and ${t.fieldId} is not null and ${t.startsAt} is not null`),
    index("matches_season_idx").on(t.seasonId, t.roundId),
    index("matches_starts_idx").on(t.startsAt),
  ],
)

export const matchReferees = pgTable(
  "match_referees",
  {
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    role: refereeRoleEnum("role").notNull().default("central"),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.userId] }), uniqueIndex("match_referees_one_central").on(t.matchId).where(sql`${t.role} = 'central'`)],
)

/** Alineación y pase de lista. La asistencia para liguilla (decisión 8) sale de `checked_in`. */
export const lineups = pgTable(
  "lineups",
  {
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
    seasonTeamId: uuid("season_team_id")
      .notNull()
      .references(() => seasonTeams.id, { onDelete: "cascade" }),
    number: smallint("number").notNull(),
    starter: boolean("starter").notNull().default(false),
    checkedIn: boolean("checked_in").notNull().default(false),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    formation: text("formation"),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.playerId] }), index("lineups_player_idx").on(t.playerId).where(sql`${t.checkedIn}`)],
)

/** ROADMAP 10.2: los eventos son la fuente de verdad del marcador y las estadísticas. */
export const matchEvents = pgTable(
  "match_events",
  {
    id: pk(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    type: eventTypeEnum("type").notNull(),
    /** null en captura rápida */
    minute: smallint("minute"),
    seasonTeamId: uuid("season_team_id")
      .notNull()
      .references(() => seasonTeams.id),
    playerId: uuid("player_id").references(() => players.id),
    /** Asistencia en goles; jugador que sale en cambios */
    relatedPlayerId: uuid("related_player_id").references(() => players.id),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    /** Idempotencia del modo sin internet: el cliente genera el id y lo reenvía sin duplicar */
    syncId: uuid("sync_id").unique(),
    /** Deshacer o corrección: se marca, no se borra (auditoría) */
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("match_events_match_idx").on(t.matchId).where(sql`${t.voidedAt} is null`),
    index("match_events_player_idx").on(t.playerId, t.type).where(sql`${t.voidedAt} is null`),
    check("match_events_minute", sql`${t.minute} is null or ${t.minute} between 0 and 200`),
    check("match_events_player_required", sql`${t.type} = 'mvp' or ${t.playerId} is not null`),
  ],
)

// ---------------------------------------------------------------- disciplina, tabla y pagos

export const sanctions = pgTable(
  "sanctions",
  {
    id: pk(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    playerId: uuid("player_id").references(() => players.id, { onDelete: "cascade" }),
    seasonTeamId: uuid("season_team_id")
      .notNull()
      .references(() => seasonTeams.id, { onDelete: "cascade" }),
    kind: sanctionKindEnum("kind").notNull(),
    games: smallint("games").notNull(),
    /** Partidos que le faltan; llega a 0 al cumplirse */
    remaining: smallint("remaining").notNull(),
    reason: text("reason").notNull(),
    originMatchId: uuid("origin_match_id").references(() => matches.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    liftedBy: uuid("lifted_by").references(() => users.id, { onDelete: "set null" }),
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check("sanctions_games", sql`${t.games} >= 1 and ${t.remaining} between 0 and ${t.games}`),
    index("sanctions_active_idx").on(t.seasonId, t.playerId).where(sql`${t.remaining} > 0 and ${t.liftedAt} is null`),
  ],
)

export const tableAdjustments = pgTable("table_adjustments", {
  id: pk(),
  seasonId: uuid("season_id")
    .notNull()
    .references(() => seasons.id, { onDelete: "cascade" }),
  seasonTeamId: uuid("season_team_id")
    .notNull()
    .references(() => seasonTeams.id, { onDelete: "cascade" }),
  points: smallint("points").notNull(),
  reason: text("reason").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
})

export const payments = pgTable(
  "payments",
  {
    id: pk(),
    seasonTeamId: uuid("season_team_id")
      .notNull()
      .references(() => seasonTeams.id, { onDelete: "restrict" }),
    concept: paymentConceptEnum("concept").notNull(),
    description: text("description").notNull(),
    /** Centavos */
    amount: integer("amount").notNull(),
    status: paymentStatusEnum("status").notNull().default("pendiente"),
    dueDate: date("due_date"),
    method: paymentMethodEnum("method"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    receivedBy: uuid("received_by").references(() => users.id, { onDelete: "set null" }),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
    sanctionId: uuid("sanction_id").references(() => sanctions.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    check("payments_amount_positive", sql`${t.amount} > 0`),
    check("payments_paid_consistency", sql`(${t.status} = 'pagado') = (${t.paidAt} is not null and ${t.method} is not null)`),
    // Un solo cargo de arbitraje por equipo y partido (al recalcular no se duplica)
    uniqueIndex("payments_referee_fee_unique").on(t.seasonTeamId, t.matchId).where(sql`${t.concept} = 'arbitraje'`),
    index("payments_team_idx").on(t.seasonTeamId, t.status),
  ],
)

/** Foto de la tabla al cerrar cada jornada (ROADMAP §6, rendimiento de la tabla histórica). */
export const standingsSnapshots = pgTable(
  "standings_snapshots",
  {
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    round: smallint("round").notNull(),
    rows: jsonb("rows").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.round] })],
)
