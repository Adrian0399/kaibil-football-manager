"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react"
import { createEmptyState, createSeed, playMatch, STATE_VERSION, toISODate, uid } from "./seed"
import { scoreFromEvents } from "./selectors"
import type {
  AdjustmentRec,
  EventRec,
  FieldBlock,
  InstanceConfig,
  InviteRec,
  LeagueRec,
  MatchRec,
  NotificationRec,
  PaymentRec,
  PlayerRec,
  ProtoState,
  ProtoView,
  SanctionRec,
  Session,
  TeamRec,
  UserRec,
  UserRole,
  VenueRec,
} from "./types"

const STORAGE_KEY = "kaibil-prototipo"
const SESSION_KEY = "kaibil-sesion"

/**
 * Cada acción equivale a una llamada a la API (ver PROGRESO.md, "Mapa de la API").
 * `at` y `who` los pone el cliente en la demo; en producción los pone el backend.
 */
export type Action =
  | { type: "hydrate"; state: ProtoState }
  // Instancia y usuarios
  | { type: "setup"; config: InstanceConfig; admin: UserRec; venue?: VenueRec; at: number }
  | { type: "updateConfig"; config: InstanceConfig; at: number; who: string }
  | { type: "updateUser"; userId: string; patch: Partial<UserRec>; at: number; who: string; log?: string }
  | { type: "createInvite"; invite: InviteRec; player?: PlayerRec; at: number }
  | { type: "acceptInvite"; code: string; user: UserRec; at: number }
  | { type: "validatePlayer"; playerId: string; at: number; who: string }
  // Sedes
  | { type: "saveVenue"; venue: VenueRec; at: number; who: string }
  | { type: "addBlock"; block: FieldBlock; at: number; who: string }
  | { type: "removeBlock"; id: string }
  // Ligas, equipos y calendario
  | { type: "createLeague"; league: LeagueRec; teams: TeamRec[]; matches: MatchRec[]; at: number; who: string }
  | { type: "updateLeague"; leagueId: string; patch: Partial<LeagueRec>; at: number; who: string }
  | { type: "updateTeam"; teamId: string; patch: Partial<TeamRec>; at: number; who: string }
  | { type: "reschedule"; matchId: string; date: string; time: string; field: string; refereeId: string; at: number; who: string }
  | { type: "addMatches"; leagueId: string; matches: MatchRec[]; at: number; who: string; label: string }
  | { type: "simulateRound"; leagueId: string; round: number; at: number; who: string }
  | { type: "setChampion"; leagueId: string; champion: NonNullable<LeagueRec["champion"]>; at: number }
  // Plantel
  | { type: "invite"; teamId: string; player: PlayerRec; isNew: boolean; at: number; who: string }
  | { type: "removePlayer"; teamId: string; playerId: string; at: number; who: string }
  | { type: "setLineup"; teamId: string; formation: string; lineup: string[] }
  | { type: "updatePlayer"; playerId: string; patch: Partial<PlayerRec> }
  // Partido
  | { type: "checkIn"; matchId: string; side: "home" | "away"; ids: string[] }
  | { type: "startPeriod"; matchId: string; period: "1T" | "2T"; at: number }
  | { type: "halftime"; matchId: string }
  | { type: "addEvent"; matchId: string; event: EventRec }
  | { type: "undoEvent"; matchId: string }
  | { type: "finish"; matchId: string }
  | { type: "quickResult"; matchId: string; events: EventRec[] }
  | { type: "sign"; matchId: string; notes: string; at: number; who: string }
  | { type: "correctMatch"; matchId: string; events: EventRec[]; reason: string; at: number; who: string }
  // Disciplina, tabla y pagos
  | { type: "addSanction"; sanction: SanctionRec; who: string }
  | { type: "liftSanction"; id: string; at: number; who: string }
  | { type: "addAdjustment"; adjustment: AdjustmentRec; who: string }
  | { type: "removeAdjustment"; id: string }
  | { type: "addPayment"; payment: PaymentRec; at: number; who: string }
  | { type: "pay"; id: string; method: NonNullable<PaymentRec["method"]>; at: number; who: string }
  // Avisos
  | { type: "readNotifications"; ids: string[] }

function updateMatch(state: ProtoState, id: string, fn: (m: MatchRec) => MatchRec): ProtoState {
  return { ...state, matches: state.matches.map((m) => (m.id === id ? fn(m) : m)) }
}

function withScore(m: MatchRec, events: EventRec[]): MatchRec {
  const s = scoreFromEvents(events)
  return { ...m, events, homeGoals: s.home, awayGoals: s.away }
}

function log(state: ProtoState, who: string, action: string, detail: string, at: number): ProtoState {
  return { ...state, activity: [{ id: uid("a"), who, action, detail, at }, ...state.activity] }
}

function notify(state: ProtoState, n: Omit<NotificationRec, "id" | "unread">): ProtoState {
  return { ...state, notifications: [{ ...n, id: uid("n"), unread: true }, ...state.notifications] }
}

function today(at: number) {
  return toISODate(new Date(at))
}

/** Efectos de cerrar una cédula: suspensiones, acumulación de amarillas, cargos y avisos. */
function signMatch(state: ProtoState, action: Extract<Action, { type: "sign" }>): ProtoState {
  const match = state.matches.find((m) => m.id === action.matchId)
  if (!match || match.signed) return state
  const league = state.leagues.find((l) => l.id === match.leagueId)!
  const home = state.teams[match.homeId]!
  const away = state.teams[match.awayId]!
  const reds = new Set(match.events.filter((e) => e.type === "roja").map((e) => e.playerId))
  const players = { ...state.players }
  const sanctions = state.sanctions.map((s) => ({ ...s }))
  const newSanctions: SanctionRec[] = []

  // 1. Los suspendidos de ambos equipos cumplen un partido
  for (const pid of [...home.playerIds, ...away.playerIds]) {
    const p = players[pid]
    if (!p || p.status !== "suspendido" || reds.has(pid)) continue
    const left = (p.suspendedGames ?? 1) - 1
    players[pid] = { ...p, status: left > 0 ? "suspendido" : "activo", suspendedGames: Math.max(0, left) }
    if (left <= 0) sanctions.forEach((s) => s.playerId === pid && (s.active = false))
  }

  // 2. Rojas de hoy
  for (const pid of reds) {
    const teamId = match.events.find((e) => e.playerId === pid)!.side === "local" ? home.id : away.id
    players[pid] = { ...players[pid]!, status: "suspendido", suspendedGames: league.discipline.redGames }
    newSanctions.push({ id: uid("s"), playerId: pid, teamId, kind: "roja", games: league.discipline.redGames, reason: `Tarjeta roja en la jornada ${match.round}`, at: action.at, active: true })
  }

  // 3. Acumulación de amarillas en la temporada
  const yellowsToday = match.events.filter((e) => e.type === "amarilla" && !reds.has(e.playerId))
  for (const e of yellowsToday) {
    const total = state.matches
      .filter((m) => m.leagueId === league.id && (m.signed || m.id === match.id))
      .flatMap((m) => m.events)
      .filter((x) => x.type === "amarilla" && x.playerId === e.playerId).length
    if (total > 0 && total % league.discipline.yellowsForSuspension === 0) {
      const teamId = e.side === "local" ? home.id : away.id
      players[e.playerId] = { ...players[e.playerId]!, status: "suspendido", suspendedGames: 1 }
      newSanctions.push({ id: uid("s"), playerId: e.playerId, teamId, kind: "amarillas", games: 1, reason: `${total} amarillas acumuladas`, at: action.at, active: true })
    }
  }

  // 4. Cargos: arbitraje de ambos equipos y multa por roja
  const date = today(action.at)
  const charges: PaymentRec[] = [home, away].map((t) => ({ id: uid("pay"), teamId: t.id, concept: `Arbitraje jornada ${match.round}`, amount: state.config.fees.arbitraje, date, status: "pendiente" as const }))
  for (const s of newSanctions.filter((x) => x.kind === "roja")) {
    charges.push({ id: uid("pay"), teamId: s.teamId, concept: `Multa por tarjeta roja (${players[s.playerId]!.name})`, amount: state.config.fees.roja, date, status: "pendiente" })
  }

  const score = `${home.name} ${match.homeGoals}-${match.awayGoals} ${away.name}`
  let next: ProtoState = {
    ...updateMatch({ ...state, players }, action.matchId, (m) => ({ ...m, status: "validado", signed: true, notes: action.notes || undefined })),
    sanctions: [...newSanctions, ...sanctions],
    payments: state.config.modules.pagos ? [...charges, ...state.payments] : state.payments,
  }
  next = notify(next, { title: "Resultado final", body: score, at: action.at, kind: "resultado", href: `/partidos/${match.id}`, roles: ["admin", "dt", "jugador"], teamIds: [home.id, away.id] })
  for (const s of newSanctions) {
    next = notify(next, { title: `${players[s.playerId]!.name} suspendido`, body: `${s.reason}: no puede jugar ${s.games === 1 ? "el próximo partido" : `${s.games} partidos`}.`, at: action.at, kind: "aviso", href: `/jugadores/${s.playerId}`, roles: ["admin", "dt", "jugador"], teamIds: [s.teamId] })
  }
  return log(next, action.who, `cerró la cédula de ${home.name} vs ${away.name}`, `${match.homeGoals}-${match.awayGoals}`, action.at)
}

export function reducer(state: ProtoState, action: Action): ProtoState {
  switch (action.type) {
    case "hydrate":
      return action.state

    // ------------------------------------------------ instancia y usuarios
    case "setup":
      return log(
        { ...state, config: { ...action.config, setupDone: true }, users: [action.admin], venues: action.venue ? [action.venue] : [] },
        action.admin.name,
        "configuró la instancia",
        action.config.name,
        action.at,
      )
    case "updateConfig":
      return log({ ...state, config: action.config }, action.who, "actualizó la configuración", action.config.name, action.at)
    case "updateUser": {
      const u = state.users.find((x) => x.id === action.userId)
      if (!u) return state
      const next = { ...state, users: state.users.map((x) => (x.id === action.userId ? { ...x, ...action.patch } : x)) }
      return action.log ? log(next, action.who, action.log, u.name, action.at) : next
    }
    case "createInvite": {
      let next: ProtoState = { ...state, invites: [action.invite, ...state.invites] }
      if (action.player && action.invite.teamId) {
        const team = state.teams[action.invite.teamId]!
        next = {
          ...next,
          players: { ...next.players, [action.player.id]: action.player },
          teams: { ...next.teams, [team.id]: { ...team, playerIds: [...team.playerIds, action.player.id] } },
        }
      }
      const where = action.invite.teamId ? ` a ${state.teams[action.invite.teamId]?.name}` : ""
      return log(next, action.invite.createdBy, `invitó a ${action.invite.name}${where}`, `Código ${action.invite.code}`, action.at)
    }
    case "acceptInvite": {
      const inv = state.invites.find((i) => i.code === action.code)
      if (!inv || inv.usedBy) return state
      let next: ProtoState = {
        ...state,
        users: [...state.users, action.user],
        invites: state.invites.map((i) => (i.code === action.code ? { ...i, usedBy: action.user.id } : i)),
      }
      if (inv.playerId && state.players[inv.playerId]) {
        next = { ...next, players: { ...next.players, [inv.playerId]: { ...next.players[inv.playerId]!, name: action.user.name, photo: action.user.photo } } }
      }
      if (inv.role === "dt" && inv.teamId) {
        const team = next.teams[inv.teamId]!
        next = { ...next, teams: { ...next.teams, [team.id]: { ...team, coach: action.user.name, coachId: action.user.id } } }
      }
      next = notify(next, { title: "Nuevo registro", body: `${action.user.name} aceptó su invitación${inv.teamId ? ` a ${state.teams[inv.teamId]?.name}` : ""}.`, at: action.at, kind: "aviso", href: "/admin/usuarios?tab=validar", roles: ["admin"] })
      return log(next, action.user.name, "creó su cuenta con invitación", inv.code, action.at)
    }
    case "validatePlayer": {
      const p = state.players[action.playerId]
      if (!p) return state
      return log({ ...state, players: { ...state.players, [p.id]: { ...p, status: "activo" } } }, action.who, `validó el registro de ${p.name}`, "Identificación revisada", action.at)
    }

    // ------------------------------------------------ sedes
    case "saveVenue": {
      const exists = state.venues.some((v) => v.id === action.venue.id)
      const venues = exists ? state.venues.map((v) => (v.id === action.venue.id ? action.venue : v)) : [...state.venues, action.venue]
      return log({ ...state, venues }, action.who, exists ? `editó la sede ${action.venue.name}` : `dio de alta la sede ${action.venue.name}`, `${action.venue.fields.length} canchas`, action.at)
    }
    case "addBlock":
      return log({ ...state, blocks: [...state.blocks, action.block] }, action.who, `bloqueó ${action.block.field}`, `${action.block.date}: ${action.block.reason}`, action.at)
    case "removeBlock":
      return { ...state, blocks: state.blocks.filter((b) => b.id !== action.id) }

    // ------------------------------------------------ ligas, equipos, calendario
    case "createLeague":
      return log(
        {
          ...state,
          leagues: [...state.leagues, action.league],
          teams: { ...state.teams, ...Object.fromEntries(action.teams.map((t) => [t.id, t])) },
          matches: [...state.matches, ...action.matches],
          payments: state.config.modules.pagos
            ? [...action.teams.map((t) => ({ id: uid("pay"), teamId: t.id, concept: `Inscripción ${action.league.season}`, amount: state.config.fees.inscripcion, date: today(action.at), status: "pendiente" as const })), ...state.payments]
            : state.payments,
        },
        action.who,
        `creó la liga ${action.league.name}`,
        `${action.teams.length} equipos, ${action.league.totalRounds} jornadas`,
        action.at,
      )
    case "updateLeague": {
      const l = state.leagues.find((x) => x.id === action.leagueId)
      if (!l) return state
      return log({ ...state, leagues: state.leagues.map((x) => (x.id === l.id ? { ...x, ...action.patch } : x)) }, action.who, `cambió las reglas de ${l.name}`, Object.keys(action.patch).join(", "), action.at)
    }
    case "updateTeam": {
      const t = state.teams[action.teamId]
      if (!t) return state
      let next: ProtoState = { ...state, teams: { ...state.teams, [t.id]: { ...t, ...action.patch } } }
      // El DT nuevo recibe el equipo en su cuenta; el anterior lo pierde
      if (action.patch.coachId !== undefined && action.patch.coachId !== t.coachId) {
        next = {
          ...next,
          users: next.users.map((u) =>
            u.id === action.patch.coachId
              ? { ...u, roles: u.roles.includes("dt") ? u.roles : [...u.roles, "dt"], teamIds: [...new Set([...u.teamIds, t.id])] }
              : u.id === t.coachId
                ? { ...u, teamIds: u.teamIds.filter((x) => x !== t.id) }
                : u,
          ),
        }
      }
      return log(next, action.who, `editó el equipo ${action.patch.name ?? t.name}`, Object.keys(action.patch).join(", "), action.at)
    }
    case "reschedule": {
      const match = state.matches.find((m) => m.id === action.matchId)
      if (!match) return state
      const home = state.teams[match.homeId]!
      const away = state.teams[match.awayId]!
      const moved = match.date !== action.date || match.time !== action.time || match.field !== action.field
      let next = updateMatch(state, action.matchId, (m) => ({ ...m, date: action.date, time: action.time, field: action.field, refereeId: action.refereeId, status: moved ? "reprogramado" : m.status }))
      if (moved) {
        next = notify(next, { title: "Cambio de horario", body: `${home.name} vs ${away.name} se juega el ${action.date} a las ${action.time} en ${action.field}.`, at: action.at, kind: "aviso", href: `/partidos/${match.id}`, roles: ["dt", "jugador", "arbitro", "admin"], teamIds: [home.id, away.id] })
      }
      if (action.refereeId !== match.refereeId) {
        next = notify(next, { title: "Partido asignado", body: `Arbitras ${home.name} vs ${away.name}, ${action.date} ${action.time}.`, at: action.at, kind: "partido", href: `/partidos/${match.id}`, roles: ["arbitro"], userIds: [action.refereeId] })
      }
      return log(next, action.who, `${moved ? "reprogramó" : "cambió el árbitro de"} ${home.name} vs ${away.name}`, `${action.date} ${action.time}, ${action.field}`, action.at)
    }
    case "addMatches":
      return log({ ...state, matches: [...state.matches, ...action.matches] }, action.who, action.label, `${action.matches.length} partidos`, action.at)
    case "simulateRound": {
      // Solo demo: juega con resultados aleatorios los partidos pendientes de la jornada
      let seed = action.at % 2147483647
      const rand = () => {
        seed = (seed * 16807) % 2147483647
        return (seed - 1) / 2147483646
      }
      const league = state.leagues.find((l) => l.id === action.leagueId)!
      const half = league.modality === "11v11" ? 45 : 25
      let next = state
      for (const m of state.matches.filter((x) => x.leagueId === action.leagueId && x.round === action.round && !x.signed)) {
        const played = playMatch(m, next.teams, next.players, rand, half)
        next = updateMatch(next, m.id, () => ({ ...played, status: "finalizado", signed: false, periodStartedAt: undefined }))
        next = signMatch(next, { type: "sign", matchId: m.id, notes: "", at: action.at, who: action.who })
      }
      return log(next, action.who, `simuló la jornada ${action.round} de ${league.name}`, "Demo", action.at)
    }
    case "setChampion": {
      const l = state.leagues.find((x) => x.id === action.leagueId)!
      const next = { ...state, leagues: state.leagues.map((x) => (x.id === l.id ? { ...x, champion: action.champion } : x)) }
      return notify(next, { title: `¡${state.teams[action.champion.first]?.name} campeón!`, body: `${l.name}, ${l.season}.`, at: action.at, kind: "resultado", href: `/ligas/${l.id}?tab=liguilla`, roles: ["admin", "dt", "jugador", "arbitro"] })
    }

    // ------------------------------------------------ plantel
    case "invite": {
      const team = state.teams[action.teamId]!
      return log(
        {
          ...state,
          players: { ...state.players, [action.player.id]: action.player },
          teams: { ...state.teams, [team.id]: { ...team, playerIds: [...team.playerIds, action.player.id] } },
        },
        action.who,
        `inscribió a ${action.player.name} en ${team.name}`,
        action.isNew ? "Jugador nuevo, por validar" : "Jugador existente",
        action.at,
      )
    }
    case "removePlayer": {
      const team = state.teams[action.teamId]!
      const name = state.players[action.playerId]?.name ?? ""
      return log(
        { ...state, teams: { ...state.teams, [team.id]: { ...team, playerIds: team.playerIds.filter((p) => p !== action.playerId), lineup: team.lineup.filter((p) => p !== action.playerId) } } },
        action.who,
        `dio de baja a ${name} de ${team.name}`,
        "",
        action.at,
      )
    }
    case "setLineup": {
      const team = state.teams[action.teamId]!
      return { ...state, teams: { ...state.teams, [team.id]: { ...team, formation: action.formation, lineup: action.lineup } } }
    }
    case "updatePlayer": {
      const p = state.players[action.playerId]
      return p ? { ...state, players: { ...state.players, [p.id]: { ...p, ...action.patch } } } : state
    }

    // ------------------------------------------------ partido
    case "checkIn":
      return updateMatch(state, action.matchId, (m) => ({ ...m, checkIn: { ...m.checkIn, [action.side]: action.ids } }))
    case "startPeriod":
      return updateMatch(state, action.matchId, (m) => ({ ...m, status: "en-vivo", period: action.period, periodStartedAt: action.at }))
    case "halftime":
      return updateMatch(state, action.matchId, (m) => ({ ...m, status: "medio-tiempo", period: "MT", periodStartedAt: undefined }))
    case "addEvent":
      return updateMatch(state, action.matchId, (m) => withScore(m, [...m.events, action.event]))
    case "undoEvent":
      return updateMatch(state, action.matchId, (m) => withScore(m, m.events.slice(0, -1)))
    case "finish":
      return updateMatch(state, action.matchId, (m) => ({ ...m, status: "finalizado", period: "FIN", periodStartedAt: undefined }))
    case "quickResult":
      return updateMatch(state, action.matchId, (m) => ({ ...withScore(m, action.events), status: "finalizado", period: "FIN", periodStartedAt: undefined }))
    case "sign":
      return signMatch(state, action)
    case "correctMatch": {
      const m = state.matches.find((x) => x.id === action.matchId)
      if (!m) return state
      const after = scoreFromEvents(action.events)
      const home = state.teams[m.homeId]!
      const away = state.teams[m.awayId]!
      return log(
        updateMatch(state, m.id, (x) => withScore(x, action.events)),
        action.who,
        `corrigió el resultado de ${home.name} vs ${away.name}`,
        `${m.homeGoals}-${m.awayGoals} → ${after.home}-${after.away}. Motivo: ${action.reason}`,
        action.at,
      )
    }

    // ------------------------------------------------ disciplina, tabla, pagos
    case "addSanction": {
      const s = action.sanction
      const p = state.players[s.playerId]!
      const next: ProtoState = {
        ...state,
        sanctions: [s, ...state.sanctions],
        players: { ...state.players, [p.id]: { ...p, status: "suspendido", suspendedGames: (p.status === "suspendido" ? (p.suspendedGames ?? 0) : 0) + s.games } },
      }
      return log(notify(next, { title: `${p.name} suspendido`, body: `${s.reason}. ${s.games} ${s.games === 1 ? "partido" : "partidos"}.`, at: s.at, kind: "aviso", href: `/jugadores/${p.id}`, roles: ["admin", "dt", "jugador"], teamIds: [s.teamId] }), action.who, `sancionó a ${p.name}`, `${s.games} partidos: ${s.reason}`, s.at)
    }
    case "liftSanction": {
      const s = state.sanctions.find((x) => x.id === action.id)
      if (!s) return state
      const p = state.players[s.playerId]!
      const stillActive = state.sanctions.some((x) => x.id !== s.id && x.active && x.playerId === p.id)
      return log(
        {
          ...state,
          sanctions: state.sanctions.map((x) => (x.id === s.id ? { ...x, active: false } : x)),
          players: stillActive ? state.players : { ...state.players, [p.id]: { ...p, status: "activo", suspendedGames: 0 } },
        },
        action.who,
        `levantó la sanción de ${p.name}`,
        s.reason,
        action.at,
      )
    }
    case "addAdjustment": {
      const a = action.adjustment
      return log({ ...state, adjustments: [...state.adjustments, a] }, action.who, `ajustó ${a.points > 0 ? "+" : ""}${a.points} puntos a ${state.teams[a.teamId]?.name}`, a.reason, a.at)
    }
    case "removeAdjustment":
      return { ...state, adjustments: state.adjustments.filter((a) => a.id !== action.id) }
    case "addPayment":
      return log({ ...state, payments: [action.payment, ...state.payments] }, action.who, `cargó ${action.payment.concept} a ${state.teams[action.payment.teamId]?.name}`, `$${action.payment.amount}`, action.at)
    case "pay": {
      const p = state.payments.find((x) => x.id === action.id)
      if (!p) return state
      return log(
        { ...state, payments: state.payments.map((x) => (x.id === p.id ? { ...x, status: "pagado", method: action.method, paidAt: action.at } : x)) },
        action.who,
        `registró el pago de ${state.teams[p.teamId]?.name}`,
        `${p.concept}, $${p.amount} en ${action.method}`,
        action.at,
      )
    }

    case "readNotifications":
      return { ...state, notifications: state.notifications.map((n) => (action.ids.includes(n.id) ? { ...n, unread: false } : n)) }
  }
}

// ---------------------------------------------------------------- proveedor

type Ctx = {
  state: ProtoView
  dispatch: (a: Action) => void
  /** Restaura los datos de ejemplo */
  reset: () => void
  /** Borra todo: simula una instancia recién instalada */
  wipe: () => void
  session: Session | null
  login: (userId: string, role?: UserRole) => void
  logout: () => void
}
const StoreContext = createContext<Ctx | null>(null)

function load(): ProtoState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ProtoState
    return parsed.version === STATE_VERSION ? parsed : null
  } catch {
    return null
  }
}

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

/**
 * Estado de la demo en el navegador. Los datos se guardan en localStorage y se sincronizan entre pestañas:
 * abre el árbitro en una pestaña y "En vivo" en otra para ver el marcador moverse.
 * La sesión se lee al cargar cada pestaña, así que puedes tener una pestaña como árbitro y otra sin sesión.
 * En producción esto lo reemplaza la API + Socket.IO.
 */
export function ProtoStoreProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [state, rawDispatch] = useReducer((s: ProtoState | null, a: Action) => (a.type === "hydrate" ? a.state : s ? reducer(s, a) : s), null)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const fromStorage = useRef(false)

  useEffect(() => {
    const initial = load() ?? createSeed()
    rawDispatch({ type: "hydrate", state: initial })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la sesión de localStorage al montar
    setSession(loadSession())
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      try {
        fromStorage.current = true
        rawDispatch({ type: "hydrate", state: JSON.parse(e.newValue) as ProtoState })
      } catch {}
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  useEffect(() => {
    if (!state) return
    if (fromStorage.current) {
      fromStorage.current = false
      return
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {}
  }, [state])

  // Color de la instancia
  useEffect(() => {
    if (state?.config.brand) document.documentElement.setAttribute("data-brand", state.config.brand)
  }, [state?.config.brand])

  const saveSession = useCallback((s: Session | null) => {
    setSession(s)
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
      else localStorage.removeItem(SESSION_KEY)
    } catch {}
  }, [])

  const users = state?.users
  // Si se pasa el rol (cuenta recién creada) no se busca al usuario: el estado aún no se actualiza.
  // La sesión se valida abajo (validSession) contra los usuarios reales.
  const login = useCallback(
    (userId: string, role?: UserRole) => {
      const u = users?.find((x) => x.id === userId)
      const r = role && (!u || u.roles.includes(role)) ? role : u?.roles[0]
      if (r) saveSession({ userId, role: r })
    },
    [users, saveSession],
  )
  const logout = useCallback(() => saveSession(null), [saveSession])
  const dispatch = useCallback((a: Action) => rawDispatch(a), [])
  const reset = useCallback(() => rawDispatch({ type: "hydrate", state: createSeed() }), [])
  const wipe = useCallback(() => {
    saveSession(null)
    rawDispatch({ type: "hydrate", state: createEmptyState() })
  }, [saveSession])

  // Una sesión cuyo usuario ya no existe (demo reiniciada) o está desactivado se descarta
  const validSession = session && state?.users.some((u) => u.id === session.userId && u.active && u.roles.includes(session.role)) ? session : null
  const view = useMemo<ProtoView | null>(() => (state ? { ...state, role: validSession?.role ?? "publico", userId: validSession?.userId } : null), [state, validSession])

  if (!view || session === undefined) return <>{fallback}</>
  return <StoreContext.Provider value={{ state: view, dispatch, reset, wipe, session: validSession, login, logout }}>{children}</StoreContext.Provider>
}

export function useProto() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error("useProto debe usarse dentro de <ProtoStoreProvider>")
  return ctx
}

/** Marca de tiempo para acciones (fuera del render). */
export function stamp() {
  return Date.now()
}

/** Hora actual que se actualiza cada `interval` ms (para relojes y "hace X min"). */
export function useNow(interval = 1000) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, interval)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [interval])
  return now
}

/** Fecha de hoy (YYYY-MM-DD) sin leer el reloj durante el render. Vacía hasta montar. */
export function useToday() {
  const now = useNow(60_000)
  return now ? toISODate(new Date(now)) : ""
}
