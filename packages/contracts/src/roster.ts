import { z } from "zod"
import { hexColor, name, short } from "./common"
import { Foot, Position } from "./enums"

export const TeamPatch = z.object({
  name: name(2, 60).optional(),
  short: short.optional(),
  primaryColor: hexColor.optional(),
  secondaryColor: hexColor.optional(),
  awayPrimaryColor: hexColor.nullable().optional(),
  awaySecondaryColor: hexColor.nullable().optional(),
  crestId: z.uuid().nullable().optional(),
})

export const AssignStaff = z.object({ userId: z.uuid(), role: z.enum(["dt", "delegado"]) })

const number = z.number().int().min(0).max(99)

/** Agregar a un jugador que ya tiene cuenta (los nuevos llegan por invitación). */
export const AddToRoster = z.object({ playerId: z.uuid(), number, position: Position.optional() })

export const RosterPatch = z.object({
  number: number.optional(),
  position: Position.nullable().optional(),
  captain: z.boolean().optional(),
  /** El DT marca lesionados; suspendido lo maneja disciplina */
  status: z.enum(["activo", "lesionado"]).optional(),
})

/** Solo el administrador, dentro del plazo de altas (ROADMAP 5.1). */
export const Transfer = z.object({ toSeasonTeamId: z.uuid(), number, reason: z.string().trim().min(5).max(200) })

export const PlayerPatch = z.object({
  nickname: z.string().trim().max(30).nullable().optional(),
  position: Position.nullable().optional(),
  foot: Foot.nullable().optional(),
  photoId: z.uuid().optional(),
  idDocumentId: z.uuid().nullable().optional(),
})
