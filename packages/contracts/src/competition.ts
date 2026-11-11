import { z } from "zod"
import { isoDate } from "./common"
import { PaymentConcept, PaymentMethod } from "./enums"

const id = z.uuid()

export const StandingsQuery = z.object({
  /** Tabla al cierre de esa jornada (ROADMAP 4.9) */
  round: z.coerce.number().int().min(1).optional(),
  /** Incluye los partidos que se están jugando */
  live: z.enum(["true", "false"]).optional(),
})

export const AdjustmentInput = z.object({ seasonTeamId: id, points: z.number().int().min(-50).max(50).refine((n) => n !== 0, "No puede ser 0"), reason: z.string().trim().min(5).max(300) })

export const SanctionInput = z.object({ seasonId: id, playerId: id, games: z.number().int().min(1).max(50), reason: z.string().trim().min(5).max(300) })
export const LiftSanction = z.object({ reason: z.string().trim().min(5).max(300) })

/** Montos en centavos. */
export const ChargeInput = z.object({
  seasonTeamId: id,
  concept: PaymentConcept,
  description: z.string().trim().min(3).max(120),
  amount: z.number().int().min(100).max(100_000_000),
  dueDate: isoDate.optional(),
})
export const PayInput = z.object({ method: PaymentMethod.exclude(["en_linea"]) })
export const CancelCharge = z.object({ reason: z.string().trim().min(5).max(300) })
export const PaymentsQuery = z.object({ seasonId: id.optional(), seasonTeamId: id.optional(), status: z.enum(["pendiente", "pagado", "vencido", "cancelado"]).optional() })
