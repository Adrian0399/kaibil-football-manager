import type { PointsConfig } from "@kaibil/domain"
import type { PlayerStatus, PositionCode, Team, Venue } from "@/components/demo/data"
import type { MatchStatus } from "@/components/sport/matches/match-status-badge"

/** Roles con cuenta. "publico" = sin sesión. */
export type UserRole = "admin" | "arbitro" | "dt" | "jugador"
export type ProtoRole = UserRole | "publico"

export type UserRec = {
  id: string
  name: string
  email: string
  phone: string
  /** Solo demo. En producción: hash en el backend. */
  password: string
  roles: UserRole[]
  /** Perfil de jugador ligado a la cuenta */
  playerId?: string
  /** Equipos que dirige (rol DT) */
  teamIds: string[]
  active: boolean
  photo?: string
  createdAt: number
  prefs: { whatsapp: boolean; email: boolean; push: boolean }
}

export type InviteRec = {
  code: string
  name: string
  contact: string
  role: UserRole
  teamId?: string
  playerId?: string
  createdAt: number
  createdBy: string
  usedBy?: string
}

export type ModuleId = "envivo" | "liguilla" | "pagos" | "estadisticas"
export type PackageId = "basico" | "pro" | "premium"

export type InstanceConfig = {
  setupDone: boolean
  name: string
  short: string
  brand: string
  city: string
  contactEmail: string
  contactPhone: string
  timezone: string
  currency: string
  package: PackageId
  modules: Record<ModuleId, boolean>
  fees: { inscripcion: number; arbitraje: number; roja: number; amarilla: number }
}

export type PlayerRec = {
  id: string
  name: string
  number: number
  position: PositionCode
  status: PlayerStatus
  birthDate: string
  /** Partidos que le faltan de suspensión */
  suspendedGames?: number
  foot?: "Derecha" | "Izquierda" | "Ambas"
  nickname?: string
  photo?: string
}

/** Un equipo pertenece a una sola liga. Un jugador puede estar en equipos de ligas distintas. */
export type TeamRec = Team & {
  leagueId: string
  coach: string
  coachId?: string
  playerIds: string[]
  captainId?: string
  formation: string
  lineup: string[]
}

export type LeagueRec = {
  id: string
  name: string
  modality: string
  season: string
  category: string
  venueId: string
  teamIds: string[]
  doubleRound: boolean
  qualify: number
  relegate: number
  points: PointsConfig
  discipline: { yellowsForSuspension: number; redGames: number }
  days: string[]
  fields: string[]
  times: string[]
  totalRounds: number
  champion?: { first: string; second: string; third?: string }
}

export type VenueRec = Venue & { phone?: string }

export type FieldBlock = { id: string; venueId: string; field: string; date: string; reason: string }

export type EventType = "gol" | "autogol" | "penal" | "amarilla" | "roja" | "cambio"

export type EventRec = {
  id: string
  minute: number
  type: EventType
  side: "local" | "visita"
  playerId: string
  relatedId?: string
}

export type Period = "previo" | "1T" | "MT" | "2T" | "FIN"
export type Phase = "regular" | "cuartos" | "semi" | "final"

export type MatchRec = {
  id: string
  leagueId: string
  round: number
  phase: Phase
  homeId: string
  awayId: string
  /** YYYY-MM-DD */
  date: string
  time: string
  field: string
  status: MatchStatus
  period: Period
  homeGoals: number
  awayGoals: number
  events: EventRec[]
  /** Momento en que inició el periodo actual (ms) */
  periodStartedAt?: number
  checkIn: { home: string[]; away: string[] }
  refereeId: string
  signed: boolean
  notes?: string
}

export type NotificationRec = {
  id: string
  title: string
  body: string
  at: number
  unread: boolean
  kind: "partido" | "aviso" | "resultado"
  href?: string
  /** Roles que la ven */
  roles: ProtoRole[]
  /** Si existe, DT y jugadores solo la ven cuando están en alguno de estos equipos */
  teamIds?: string[]
  /** Si existe, solo la ven estas cuentas (p. ej. el árbitro asignado) */
  userIds?: string[]
}

export type ActivityRec = { id: string; who: string; action: string; detail: string; at: number }

export type SanctionRec = {
  id: string
  playerId: string
  teamId: string
  kind: "roja" | "amarillas" | "manual"
  games: number
  reason: string
  at: number
  /** Activa mientras al jugador le falten partidos */
  active: boolean
}

export type AdjustmentRec = { id: string; leagueId: string; teamId: string; points: number; reason: string; at: number }

export type PaymentStatus = "pagado" | "pendiente" | "vencido"
export type PaymentRec = {
  id: string
  teamId: string
  concept: string
  amount: number
  status: PaymentStatus
  date: string
  method?: "efectivo" | "transferencia" | "tarjeta"
  paidAt?: number
}

export type ProtoState = {
  version: number
  config: InstanceConfig
  users: UserRec[]
  invites: InviteRec[]
  venues: VenueRec[]
  blocks: FieldBlock[]
  leagues: LeagueRec[]
  teams: Record<string, TeamRec>
  players: Record<string, PlayerRec>
  matches: MatchRec[]
  notifications: NotificationRec[]
  activity: ActivityRec[]
  sanctions: SanctionRec[]
  adjustments: AdjustmentRec[]
  payments: PaymentRec[]
}

/** Sesión de la pestaña: no se comparte con el resto de pestañas. */
export type Session = { userId: string; role: UserRole }

/** Estado + sesión, tal como lo ven las pantallas. */
export type ProtoView = ProtoState & { role: ProtoRole; userId?: string }

export const ROLE_LABELS: Record<UserRole, string> = { admin: "Administrador", arbitro: "Árbitro", dt: "Director técnico", jugador: "Jugador" }
