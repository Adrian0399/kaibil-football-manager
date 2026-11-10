import { z } from "zod"
import type { DaySchedule, DisciplineConfig, PlayoffConfig, PointsConfig, Tiebreaker } from "@kaibil/domain"
import { isoDate, time } from "./common"

/**
 * Configuración de una temporada (ROADMAP 4.3 y decisiones de la sección 11).
 * Se guarda como JSON validado en `temporada.config`; los defaults reproducen una liga típica de fútbol 7.
 */

export const Points = z.object({
  win: z.number().int().min(0).max(10).default(3),
  draw: z.number().int().min(0).max(10).default(1),
  loss: z.number().int().min(-5).max(10).default(0),
  /** Punto extra al ganador de penales tras empate en fase regular (decisión 4) */
  shootoutBonus: z.number().int().min(0).max(3).optional(),
  /** Puntos por descansar (número impar de equipos) */
  bye: z.number().int().min(0).max(5).optional(),
}) satisfies z.ZodType<PointsConfig>

export const TiebreakerSchema = z.enum(["dg", "gf", "h2h", "fairplay"]) satisfies z.ZodType<Tiebreaker>

export const Discipline = z.object({
  yellowsForSuspension: z.number().int().min(0).max(20).default(3),
  redGames: z.number().int().min(1).max(20).default(1),
  secondYellowIsRed: z.boolean().default(true),
  /** Decisión 9: amarilla y roja por defecto; la azul se activa aquí */
  blueCard: z.object({ enabled: z.boolean().default(false), minutes: z.number().int().min(1).max(20).default(5) }).default({ enabled: false, minutes: 5 }),
}) satisfies z.ZodType<DisciplineConfig>

/** Decisión 3. `qualified: 0` = sin liguilla (campeón el 1.º de la tabla). */
export const Playoffs = z.object({
  qualified: z.union([z.literal(0), z.literal(2), z.literal(4), z.literal(8), z.literal(16)]).default(4),
  series: z.enum(["unico", "mejor_de_3"]).default("unico"),
  drawTiebreak: z.enum(["penales", "shootout", "posicion_tabla"]).default("posicion_tabla"),
  thirdPlace: z.boolean().default(false),
  /** Decisión 8: partidos asistidos en fase regular para jugar liguilla (0 = sin mínimo) */
  minAttendance: z.number().int().min(0).max(60).default(0),
}) satisfies z.ZodType<PlayoffConfig>

export const MatchRules = z.object({
  halfMinutes: z.number().int().min(5).max(60).default(25),
  /** null = cambios ilimitados */
  substitutions: z.number().int().min(0).max(20).nullable().default(null),
  reentry: z.boolean().default(true),
  minPlayers: z.number().int().min(3).max(11).default(5),
  /** Minutos de tolerancia antes de marcar forfeit */
  waitMinutes: z.number().int().min(0).max(60).default(15),
})

export const RosterRules = z.object({
  minPlayers: z.number().int().min(1).max(40).default(7),
  maxPlayers: z.number().int().min(1).max(60).default(20),
  /** Última fecha para altas y bajas (decisión 5). Ausente = toda la temporada */
  changesUntil: isoDate.optional(),
  /** Rango de edad de la categoría (año de nacimiento se valida al inscribir) */
  minAge: z.number().int().min(4).max(80).optional(),
  maxAge: z.number().int().min(4).max(80).optional(),
})

/** ROADMAP 5.4: no presentación. */
export const Forfeit = z.object({
  goalsFor: z.number().int().min(0).max(10).default(3),
  goalsAgainst: z.number().int().min(0).max(10).default(0),
  pointsDeduction: z.number().int().min(0).max(10).default(0),
  /** Forfeits acumulados que dan de baja al equipo (0 = nunca) */
  maxBeforeRemoval: z.number().int().min(0).max(20).default(3),
})

/** Decisión 2: una liga = una división; el descenso es opcional. */
export const Promotion = z.object({
  relegated: z.number().int().min(0).max(8).default(0),
  promoted: z.number().int().min(0).max(8).default(0),
})

export const Stats = z.object({
  /** Decisión 8: asistencias (pases de gol) opcionales */
  assists: z.boolean().default(false),
  mvp: z.boolean().default(false),
})

export const SeasonConfig = z
  .object({
    doubleRound: z.boolean().default(false),
    slots: z.number().int().min(2).max(64).default(16),
    points: Points.default({ win: 3, draw: 1, loss: 0 }),
    tiebreakers: z.array(TiebreakerSchema).min(1).max(4).default(["dg", "gf", "h2h"]),
    discipline: Discipline.default({ yellowsForSuspension: 3, redGames: 1, secondYellowIsRed: true, blueCard: { enabled: false, minutes: 5 } }),
    playoffs: Playoffs.default({ qualified: 4, series: "unico", drawTiebreak: "posicion_tabla", thirdPlace: false, minAttendance: 0 }),
    match: MatchRules.default({ halfMinutes: 25, substitutions: null, reentry: true, minPlayers: 5, waitMinutes: 15 }),
    roster: RosterRules.default({ minPlayers: 7, maxPlayers: 20 }),
    forfeit: Forfeit.default({ goalsFor: 3, goalsAgainst: 0, pointsDeduction: 0, maxBeforeRemoval: 3 }),
    promotion: Promotion.default({ relegated: 0, promoted: 0 }),
    stats: Stats.default({ assists: false, mvp: false }),
    /** Tablas y resultados visibles sin cuenta (decisión 10) */
    public: z.boolean().default(true),
  })
  .refine((c) => c.playoffs.qualified <= c.slots, { message: "No pueden clasificar más equipos que los cupos", path: ["playoffs", "qualified"] })
  .refine((c) => c.roster.minPlayers <= c.roster.maxPlayers, { message: "El mínimo de jugadores no puede ser mayor al máximo", path: ["roster", "minPlayers"] })
  .refine((c) => c.promotion.relegated + c.playoffs.qualified <= c.slots, { message: "Descenso y liguilla se traslapan", path: ["promotion", "relegated"] })
  .refine((c) => new Set(c.tiebreakers).size === c.tiebreakers.length, { message: "Criterio de desempate repetido", path: ["tiebreakers"] })

export type SeasonConfig = z.infer<typeof SeasonConfig>

/** ROADMAP 4.4: horario por día de la semana. */
export const DayScheduleSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  firstTime: time,
  slotMinutes: z.number().int().min(20).max(240),
  slots: z.number().int().min(1).max(16),
  fields: z.array(z.uuid()).min(1),
}) satisfies z.ZodType<Omit<DaySchedule, "fields"> & { fields: string[] }>

export const SeasonSchedule = z.object({
  startDate: isoDate,
  days: z.array(DayScheduleSchema).min(1),
  excludedDates: z.array(isoDate).default([]),
})

export const CreateSeason = z.object({
  leagueId: z.uuid(),
  name: z.string().trim().min(3).max(60),
  config: SeasonConfig,
  schedule: SeasonSchedule,
  /** Copiar config, horarios y opcionalmente equipos de otra temporada (ROADMAP 10.1) */
  cloneFrom: z.object({ seasonId: z.uuid(), teams: z.boolean() }).optional(),
})
