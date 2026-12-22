/**
 * Forma de las respuestas de la API (apps/api). Las entradas se validan con @kaibil/contracts;
 * aquí solo se describe lo que vuelve.
 */
import type { ModuleId, PackageId, Role, SeasonConfig, SessionUser } from "@kaibil/contracts"

export type { Role, SessionUser, SeasonConfig }

export type Page<T> = { items: T[]; nextCursor: string | null }

export type Instance =
  | { setupDone: false }
  | {
      setupDone: true
      name: string
      short: string
      color: string
      logoFileId: string | null
      city: string
      contactEmail: string | null
      contactPhone: string | null
      timezone: string
      currency: string
      package: PackageId
      modules: Record<ModuleId, boolean>
      fees?: { inscripcion: number; arbitraje: number; roja: number; amarilla: number }
    }

export type UserRow = { id: string; name: string; email: string; phone: string; active: boolean; createdAt: string; roles: Role[]; teamIds: string[]; playerId: string | null }

export type InviteRow = { code: string; name: string; contact: string; role: Role; teamId: string | null; team: string | null; createdAt: string; expiresAt: string; usedAt: string | null; createdBy: string | null }
export type InvitePreview = { code: string; name: string; role: Role; team: string | null; teamShort: string | null; by: string | null; status: "vigente" | "usada" | "vencida" }

export type AuditRow = { id: number; at: string; userId: string | null; who: string | null; entity: string; entityId: string; action: string; before: unknown; after: unknown; reason: string | null }

export type NotificationRow = { id: string; kind: "partido" | "aviso" | "resultado"; title: string; body: string; href: string | null; readAt: string | null; createdAt: string }

export type Field = { id: string; venueId: string; name: string; surface: "sintetico" | "natural" | "cemento" | "duela"; modalities: string[]; lights: boolean; roofed: boolean; lengthM: number | null; widthM: number | null; active: boolean; photos: string[] }
export type Venue = { id: string; name: string; address: string; lat: number | null; lng: number | null; phone: string | null; hours: string; services: string[]; active: boolean; mapsUrl: string; photos: string[]; fields: Field[] }
export type Occupancy = { date: string; fields: { id: string; name: string }[]; matches: { id: string; fieldId: string; time: string; status: string; leagueId: string; league: string }[]; blocks: { id: string; fieldId: string; field: string; date: string; reason: string }[] }
export type Block = Occupancy["blocks"][number]

export type SeasonStatus = "borrador" | "inscripciones" | "calendario_borrador" | "en_curso" | "liguilla" | "cerrada"
export type League = {
  id: string
  name: string
  modality: string
  category: string
  description: string | null
  venueId: string | null
  relegatesTo: string | null
  rules: string | null
  logoUrl: string | null
  active: boolean
  currentSeason: { id: string; name: string; status: SeasonStatus; startDate: string } | null
  lastClosedSeason?: { id: string; name: string; status: SeasonStatus; startDate: string; endDate: string | null } | null
  seasons?: { id: string; name: string; status: SeasonStatus; startDate: string; championId: string | null }[]
}

export type TeamRef = { id: string; teamId: string; name: string; short: string; primaryColor: string; secondaryColor: string; crestFileId: string | null; status?: string }
export type Schedule = { startDate: string; days: { weekday: number; firstTime: string; slotMinutes: number; slots: number; fields: string[] }[]; excludedDates: string[] }
export type Season = { id: string; leagueId: string; name: string; status: SeasonStatus; startDate: string; config: SeasonConfig; league: { id: string; name: string; modality: string; category: string }; schedule: Schedule; teams: TeamRef[]; championId: string | null; runnerUpId: string | null; thirdId: string | null }

export type ApiMatchStatus = "programado" | "reprogramado" | "en_vivo" | "medio_tiempo" | "finalizado" | "validado" | "suspendido" | "cancelado" | "forfeit"
export type RoundMatch = { id: string; roundId: string; homeId: string; awayId: string; fieldId: string | null; field: string | null; venueId: string | null; date: string | null; time: string | null; status: ApiMatchStatus; homeGoals: number; awayGoals: number; refereeId: string | null; referee: string | null }
export type Round = { id: string; seasonId: string; number: number; phase: string; byeSeasonTeamId: string | null; matches: RoundMatch[] }

export type CalendarPreview = { capacity: { needed: number; available: number; fits: boolean; missing: number }; skippedWeeks: { weekStart: string; round: number; available: number; needed: number }[]; unscheduledRounds: number[]; rounds: { number: number; bye: string | null; matches: { home: string; away: string; date: string; time: string; fieldId: string }[] }[] }

export type StandingRow = { teamId: string; pj: number; pg: number; pe: number; pp: number; gf: number; gc: number; dg: number; pts: number; form: ("G" | "E" | "P")[]; position: number; team: TeamRef; adjustment: number; fairPlay: number; zone: "liguilla" | "descenso" | null }
export type Standings = { seasonId: string; round: number | null; lastRound: number; tiebreakers: string[]; rows: StandingRow[] }

export type RankRow = { playerId: string; name: string; photoUrl: string | null; team: TeamRef | undefined; value: number }
export type Stats = { scorers: RankRow[]; assists: RankRow[]; yellow: RankRow[]; red: RankRow[]; mvp: RankRow[]; fairPlay: { team: TeamRef; yellow: number; red: number; blue: number; points: number }[] }

export type SeriesGame = { id: string; seriesId: string; game: number; homeId: string; awayId: string; homeGoals: number; awayGoals: number; homePens: number | null; awayPens: number | null; status: ApiMatchStatus; startsAt: string | null; date: string | null; time: string | null; field: string | null }
export type Bracket = {
  config: SeasonConfig["playoffs"]
  champion: TeamRef | null
  runnerUp: TeamRef | null
  third: TeamRef | null
  phases: { phase: string; name: string; series: { id: string; slot: number; better: TeamRef; worse: TeamRef; winner: TeamRef | null; wins: Record<string, number>; needsAnotherGame: boolean; games: SeriesGame[] }[] }[]
}

export type TeamMini = { id: string; name: string; short: string; primaryColor: string; secondaryColor: string }
export type MatchListItem = { id: string; seasonId: string; leagueId: string; league: string; round: number; phase: string; homeId: string; awayId: string; home: TeamMini; away: TeamMini; date: string | null; time: string | null; field: string | null; status: ApiMatchStatus; period: string; periodStartedAt: string | null; homeGoals: number; awayGoals: number }

export type Eligible = { playerId: string; name: string; number: number; photoUrl: string | null; attended: number; eligible: boolean; reason: string | null }
export type MatchEvent = { id: string; type: string; minute: number | null; seasonTeamId: string; playerId: string | null; player: string | null; relatedPlayerId: string | null; syncId: string | null }
export type MatchDetail = {
  id: string
  seasonId: string
  roundId: string
  seriesId: string | null
  homeId: string
  awayId: string
  status: ApiMatchStatus
  period: string
  periodStartedAt: string | null
  homeGoals: number
  awayGoals: number
  homePens: number | null
  awayPens: number | null
  forfeitBy: string | null
  notes: string | null
  signedAt: string | null
  version: number
  date: string | null
  time: string | null
  fieldId: string | null
  field: string | null
  venue: string | null
  venueId: string | null
  round: number
  phase: string
  seasonName: string
  home: { id: string; name: string }
  away: { id: string; name: string }
  halfMinutes: number
  events: MatchEvent[]
  lineups: { seasonTeamId: string; playerId: string; name: string; number: number; starter: boolean; checkedIn: boolean; formation: string | null }[]
  referees: { userId: string; name: string; role: string }[]
  canCapture: boolean
  eligible?: { home: Eligible[]; away: Eligible[] }
}

export type RosterRow = { id: string; playerId: string; name: string; nickname: string | null; number: number; position: "POR" | "DEF" | "MED" | "DEL" | null; status: "pendiente" | "activo" | "suspendido" | "lesionado" | "baja"; captain: boolean; hasAccount: boolean; photoUrl: string | null; birthDate?: string | null; attended?: number }
export type TeamDetail = {
  id: string
  name: string
  short: string
  primaryColor: string
  secondaryColor: string
  crestUrl: string | null
  staff: { userId: string; name: string; role: "dt" | "delegado" }[]
  seasons: { id: string; seasonId: string; season: string; status: string; seasonStatus: SeasonStatus; leagueId: string; league: string; modality: string }[]
  roster: RosterRow[]
  canManage: boolean
}
export type PlayerDetail = {
  id: string
  name: string
  nickname: string | null
  position: string | null
  foot: string | null
  photoUrl: string | null
  teams: { seasonTeamId: string; teamId: string; team: string; short: string; primaryColor: string; secondaryColor: string; league: string; season: string; number: number; status: string }[]
  stats: { seasonTeamId: string; pj: number; goals: number; assists: number; yellow: number; red: number; mvp: number; last: { rival: string; score: string; result: "G" | "E" | "P"; goals: number }[] }[]
  birthDate?: string | null
  idDocumentUrl?: string | null
  isMe: boolean
}
export type PendingRoster = { rosterId: string; playerId: string; name: string; number: number; birthDate: string | null; photoFileId: string | null; idDocumentFileId: string | null; hasAccount: boolean; team: string; seasonTeamId: string }

export type SanctionRow = { id: string; playerId: string | null; player: string | null; seasonTeamId: string; team: string; kind: "roja" | "doble_amarilla" | "amarillas" | "manual"; games: number; remaining: number; reason: string; originMatchId: string | null; liftedAt: string | null; createdAt: string }
export type AdjustmentRow = { id: string; seasonTeamId: string; team: string; points: number; reason: string; createdAt: string }

export type PaymentStatus = "pendiente" | "pagado" | "vencido" | "cancelado"
export type PaymentRow = { id: string; seasonTeamId: string; team: string; seasonId: string; concept: "inscripcion" | "arbitraje" | "multa" | "otro"; description: string; amount: number; status: PaymentStatus; dueDate: string | null; method: string | null; paidAt: string | null; matchId: string | null; createdAt: string }
export type Account = { seasonTeamId: string; owed: number; overdue: boolean; items: PaymentRow[] }
export type PaymentSummary = { paid: number; pending: number; overdue: number; teams: { seasonTeamId: string; team: string; owed: number; overdue: boolean; paid: number }[] }
