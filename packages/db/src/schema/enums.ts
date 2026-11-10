import { pgEnum } from "drizzle-orm/pg-core"
import {
  Category,
  EventType,
  Foot,
  MatchPeriod,
  MatchStatus,
  Modality,
  PackageId,
  PaymentConcept,
  PaymentMethod,
  PaymentStatus,
  Phase,
  PlayerStatus,
  Position,
  Role,
  SanctionKind,
  SeasonStatus,
  Surface,
} from "@kaibil/contracts"

/** pgEnum necesita una tupla no vacía; zod expone las opciones como arreglo. */
const values = <T extends string>(e: { options: readonly T[] }) => e.options as unknown as [T, ...T[]]

// Los valores salen de @kaibil/contracts: una sola fuente para front, API y base.
export const roleEnum = pgEnum("role", values(Role))
export const modalityEnum = pgEnum("modality", values(Modality))
export const surfaceEnum = pgEnum("surface", values(Surface))
export const categoryEnum = pgEnum("category", values(Category))
export const seasonStatusEnum = pgEnum("season_status", values(SeasonStatus))
export const matchStatusEnum = pgEnum("match_status", values(MatchStatus))
export const matchPeriodEnum = pgEnum("match_period", values(MatchPeriod))
export const phaseEnum = pgEnum("phase", values(Phase))
export const eventTypeEnum = pgEnum("event_type", values(EventType))
export const playerStatusEnum = pgEnum("player_status", values(PlayerStatus))
export const positionEnum = pgEnum("position", values(Position))
export const footEnum = pgEnum("foot", values(Foot))
export const sanctionKindEnum = pgEnum("sanction_kind", values(SanctionKind))
export const paymentStatusEnum = pgEnum("payment_status", values(PaymentStatus))
export const paymentMethodEnum = pgEnum("payment_method", values(PaymentMethod))
export const paymentConceptEnum = pgEnum("payment_concept", values(PaymentConcept))
export const packageEnum = pgEnum("package", values(PackageId))
export const staffRoleEnum = pgEnum("staff_role", ["dt", "delegado"])
export const refereeRoleEnum = pgEnum("referee_role", ["central", "asistente"])
export const seasonTeamStatusEnum = pgEnum("season_team_status", ["inscrito", "lista_espera", "baja"])
export const otpPurposeEnum = pgEnum("otp_purpose", ["login", "reset"])
export const notificationKindEnum = pgEnum("notification_kind", ["partido", "aviso", "resultado"])
