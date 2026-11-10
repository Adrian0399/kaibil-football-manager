import { z } from "zod"
import { hexColor, isoDate, name, short, time } from "./common"
import { Category, Modality } from "./enums"
import { SeasonConfig, SeasonSchedule } from "./season"

export const LeagueInput = z.object({
  name: name(3, 80),
  modality: Modality,
  category: Category,
  description: z.string().trim().max(500).nullable().optional(),
  venueId: z.uuid().nullable().optional(),
  /** Decisión 2: liga a la que descienden sus últimos lugares */
  relegatesTo: z.uuid().nullable().optional(),
  /** Reglamento visible para todos */
  rules: z.string().trim().max(20_000).nullable().optional(),
  logoId: z.uuid().nullable().optional(),
  active: z.boolean().default(true),
})
export const LeaguePatch = LeagueInput.partial()

export const SeasonInput = z.object({
  leagueId: z.uuid(),
  name: z.string().trim().min(3).max(60),
  config: SeasonConfig,
  schedule: SeasonSchedule,
})

/** Copia configuración y horarios de otra temporada de la misma liga; opcionalmente sus equipos (ROADMAP 10.1). */
export const CloneSeason = z.object({
  name: z.string().trim().min(3).max(60),
  startDate: isoDate,
  teams: z.boolean().default(true),
})

/** Lo que se puede cambiar según el estado de la temporada (lo valida la API). */
export const SeasonPatch = z.object({
  name: z.string().trim().min(3).max(60).optional(),
  config: SeasonConfig.optional(),
  schedule: SeasonSchedule.optional(),
})

export const TeamInput = z.object({
  name: name(2, 60),
  short,
  primaryColor: hexColor,
  secondaryColor: hexColor,
  awayPrimaryColor: hexColor.nullable().optional(),
  awaySecondaryColor: hexColor.nullable().optional(),
  crestId: z.uuid().nullable().optional(),
})

/** Inscribir: un equipo existente o uno nuevo. */
export const Enroll = z.union([z.object({ teamId: z.uuid() }), z.object({ team: TeamInput })])

/** Mover un partido o cambiar su árbitro (ROADMAP 4.7). */
export const MatchSchedulePatch = z.object({
  date: isoDate,
  time,
  fieldId: z.uuid(),
  refereeId: z.uuid().nullable().optional(),
  /** Obligatorio si el calendario ya está publicado: llega en el aviso a los equipos */
  reason: z.string().trim().max(200).optional(),
})
