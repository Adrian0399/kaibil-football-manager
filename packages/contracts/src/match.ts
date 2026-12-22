import { z } from "zod"
import { isoDate } from "./common"

const id = z.uuid()
const minute = z.number().int().min(0).max(200)

/** Pase de lista de un equipo: quiénes están presentes. */
export const CheckIn = z.object({ seasonTeamId: id, playerIds: z.array(id).max(40) })

/** Alineación que propone el DT antes del partido. */
export const LineupInput = z.object({ seasonTeamId: id, formation: z.string().trim().max(30).optional(), starters: z.array(id).max(11) })

export const StartPeriod = z.object({ period: z.enum(["1T", "2T"]) })

export const MatchEventInput = z.object({
  type: z.enum(["gol", "autogol", "penal", "amarilla", "roja", "azul", "cambio", "mvp"]),
  minute: minute.nullable().optional(),
  seasonTeamId: id,
  playerId: id.optional(),
  /** Asistencia (en goles) o jugador que sale (en cambios) */
  relatedPlayerId: id.optional(),
  /** Lo genera el cliente: reenviar el mismo evento sin internet no lo duplica */
  syncId: id,
})

/** Captura rápida al final (ROADMAP 4.8): todos los eventos de una vez, sin minuto. */
export const QuickResult = z.object({
  events: z.array(MatchEventInput.omit({ minute: true })).max(80),
  homePens: z.number().int().min(0).max(30).optional(),
  awayPens: z.number().int().min(0).max(30).optional(),
})

export const Penalties = z.object({ homePens: z.number().int().min(0).max(30), awayPens: z.number().int().min(0).max(30) })

export const Sign = z.object({ notes: z.string().trim().max(1000).optional() })

/** Corrección de un resultado validado: solo el administrador y con motivo (ROADMAP 5.5). */
export const CorrectResult = QuickResult.extend({ reason: z.string().trim().min(5).max(300) })

export const Forfeit = z.object({ absentSeasonTeamId: id, reason: z.string().trim().min(3).max(300) })

export const MatchStatusChange = z.object({ status: z.enum(["suspendido", "cancelado"]), reason: z.string().trim().min(3).max(300) })

/** Días máximos de un rango: un mes visible del calendario más holgura. */
export const MATCH_RANGE_DAYS = 62

export const MatchQuery = z
  .object({
    date: isoDate.optional(),
    /** Rango (incluye ambos extremos) para el calendario mensual */
    from: isoDate.optional(),
    to: isoDate.optional(),
    /** Solo los míos: árbitro asignado, equipos del DT o del jugador. Admin y capturista: todos */
    mine: z.enum(["true", "false"]).optional(),
    leagueId: id.optional(),
    seasonId: id.optional(),
    /** Partidos de un equipo en una temporada (local o visita) */
    seasonTeamId: id.optional(),
    status: z.string().optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: "El rango termina antes de empezar", path: ["to"] })
  .refine((q) => !q.from || !q.to || (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 <= MATCH_RANGE_DAYS, { message: `El rango no puede pasar de ${MATCH_RANGE_DAYS} días`, path: ["to"] })
