import { computeStandings, playoffSeeds, type MatchResult, type StandingRow as DomainRow } from "@kaibil/domain"
import type { BracketMatch, Player, RosterPlayer, Team, TimelineEvent } from "@/components/demo/data"
import type { EventRec, LeagueRec, MatchRec, Phase, ProtoState, ProtoView, TeamRec, UserRec } from "./types"

export const FINISHED = new Set(["finalizado", "validado"])

export function halfLength(modality: string) {
  return modality === "11v11" ? 45 : modality === "9v9" ? 35 : modality === "7v7" ? 25 : 20
}

/** Marcador a partir de los eventos. Un autogol suma al rival. */
export function scoreFromEvents(events: EventRec[]) {
  let home = 0
  let away = 0
  for (const e of events) {
    const scoring = e.type === "gol" || e.type === "penal"
    const own = e.type === "autogol"
    if (!scoring && !own) continue
    if ((e.side === "local") !== own) home++
    else away++
  }
  return { home, away }
}

export function liveMinute(match: MatchRec, league: LeagueRec | undefined, now: number) {
  const half = halfLength(league?.modality ?? "7v7")
  if (!match.periodStartedAt) return match.period === "2T" ? half + 1 : 1
  const elapsed = Math.max(0, Math.floor((now - match.periodStartedAt) / 60_000)) + 1
  if (match.period === "1T") return Math.min(elapsed, half)
  if (match.period === "2T") return Math.min(half + elapsed, half * 2)
  if (match.period === "MT") return half
  return half * 2
}

export function clockLabel(match: MatchRec, league: LeagueRec | undefined, now: number) {
  const half = halfLength(league?.modality ?? "7v7")
  if (match.period === "MT") return { clock: `${half}:00`, period: "Medio tiempo" }
  if (match.period === "FIN") return { clock: `${half * 2}:00`, period: "Final" }
  if (match.period === "previo") return { clock: match.time, period: "Por iniciar" }
  const base = match.period === "2T" ? half * 60 : 0
  const secs = match.periodStartedAt ? Math.max(0, Math.floor((now - match.periodStartedAt) / 1000)) : 0
  const total = Math.min(base + secs, base + half * 60)
  return {
    clock: `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`,
    period: match.period,
  }
}

export function teamOf(state: ProtoState, id: string): TeamRec {
  return state.teams[id]!
}

export function leagueOf(state: ProtoState, id: string) {
  return state.leagues.find((l) => l.id === id)
}

export function leagueMatches(state: ProtoState, leagueId: string) {
  return state.matches.filter((m) => m.leagueId === leagueId)
}

/** Jornada "actual": la primera con partidos sin cerrar. */
export function currentRound(state: ProtoState, leagueId: string) {
  const ms = regularMatches(state, leagueId)
  const open = ms.filter((m) => !FINISHED.has(m.status)).map((m) => m.round)
  return open.length ? Math.min(...open) : Math.max(...ms.map((m) => m.round), 1)
}

export function regularMatches(state: ProtoState, leagueId: string) {
  return leagueMatches(state, leagueId).filter((m) => m.phase === "regular")
}

export function playoffMatches(state: ProtoState, leagueId: string) {
  return leagueMatches(state, leagueId).filter((m) => m.phase !== "regular")
}

export function lastPlayedRound(state: ProtoState, leagueId: string) {
  const rounds = regularMatches(state, leagueId)
    .filter((m) => FINISHED.has(m.status))
    .map((m) => m.round)
  return rounds.length ? Math.max(...rounds) : 0
}

export function standings(state: ProtoState, leagueId: string, upToRound?: number, includeLive = false) {
  const league = leagueOf(state, leagueId)
  if (!league) return []
  const results: MatchResult[] = regularMatches(state, leagueId)
    .filter((m) => FINISHED.has(m.status) || (includeLive && m.status === "en-vivo"))
    .map((m) => ({ round: m.round, home: m.homeId, away: m.awayId, homeGoals: m.homeGoals, awayGoals: m.awayGoals }))
  const rows = computeStandings(league.teamIds, results, league.points, upToRound)
  const adj = state.adjustments.filter((a) => a.leagueId === leagueId)
  if (!adj.length) return rows
  // Ajustes del administrador (p. ej. resta por sanción). Se reordena solo por puntos y se respeta el desempate previo.
  return rows
    .map((r, i) => ({ r: { ...r, pts: r.pts + adj.filter((a) => a.teamId === r.teamId).reduce((n, a) => n + a.points, 0) }, i }))
    .sort((a, b) => b.r.pts - a.r.pts || a.i - b.i)
    .map((x) => x.r)
}

/** ¿Ya se jugaron todos los partidos de fase regular? */
export function regularDone(state: ProtoState, leagueId: string) {
  const ms = regularMatches(state, leagueId)
  return ms.length > 0 && ms.every((m) => FINISHED.has(m.status))
}

export const PHASE_NAMES: Record<Phase, string> = { regular: "Fase regular", cuartos: "Cuartos de final", semi: "Semifinales", final: "Final" }

/** Ganador de un partido de liguilla. Empate: avanza el mejor sembrado. */
export function knockoutWinner(state: ProtoState, m: MatchRec) {
  if (m.homeGoals !== m.awayGoals) return m.homeGoals > m.awayGoals ? m.homeId : m.awayId
  const rows = standings(state, m.leagueId)
  const pos = (id: string) => rows.findIndex((r) => r.teamId === id)
  return pos(m.homeId) <= pos(m.awayId) ? m.homeId : m.awayId
}

/** Cuadro real si ya hay liguilla; si no, la proyección con la tabla actual. */
export function leagueBracket(state: ProtoState, leagueId: string): { round: string; matches: BracketMatch[] }[] {
  const po = playoffMatches(state, leagueId)
  if (!po.length) return projectedBracket(state, leagueId)
  const rows = standings(state, leagueId)
  const seedOf = (id: string) => rows.findIndex((r) => r.teamId === id) + 1
  const phases: Phase[] = ["cuartos", "semi", "final"]
  return phases
    .filter((ph) => po.some((m) => m.phase === ph))
    .map((ph) => ({
      round: PHASE_NAMES[ph],
      matches: po
        .filter((m) => m.phase === ph)
        .map((m) => ({
          home: state.teams[m.homeId]!,
          away: state.teams[m.awayId]!,
          homeSeed: seedOf(m.homeId),
          awaySeed: seedOf(m.awayId),
          ...(FINISHED.has(m.status) || m.status === "en-vivo" ? { homeGoals: m.homeGoals, awayGoals: m.awayGoals } : {}),
        })),
    }))
}

// ---------------------------------------------------------------- sesión y usuarios

export function userOf(state: ProtoState, id?: string): UserRec | undefined {
  return id ? state.users.find((u) => u.id === id) : undefined
}

export function me(view: ProtoView) {
  return userOf(view, view.userId)
}

export function refName(state: ProtoState, m: MatchRec) {
  return userOf(state, m.refereeId)?.name ?? "Sin asignar"
}

export function referees(state: ProtoState) {
  return state.users.filter((u) => u.roles.includes("arbitro") && u.active)
}

/** Equipo del DT con sesión (el primero si dirige varios). */
export function myTeamId(view: ProtoView) {
  return view.role === "dt" ? me(view)?.teamIds[0] : undefined
}

export function myPlayerId(view: ProtoView) {
  return me(view)?.playerId
}

export function whoName(view: ProtoView) {
  return me(view)?.name ?? "Sistema"
}

/** Avisos que le tocan a la sesión actual. */
export function myNotifications(view: ProtoView) {
  const user = me(view)
  const myTeams = new Set([...(user?.teamIds ?? []), ...(user?.playerId ? teamsOfPlayer(view, user.playerId).map((t) => t.id) : [])])
  return view.notifications.filter(
    (n) =>
      n.roles.includes(view.role) &&
      (!n.userIds || (!!user && n.userIds.includes(user.id))) &&
      (!n.teamIds || (view.role !== "dt" && view.role !== "jugador") || n.teamIds.some((t) => myTeams.has(t))),
  )
}

export function isOn(state: ProtoState, module: keyof ProtoState["config"]["modules"]) {
  return state.config.modules[module]
}

/** Formato que espera <StandingsTable /> */
export function toTableRows(state: ProtoState, rows: DomainRow[]) {
  return rows.map((r) => ({
    team: state.teams[r.teamId]?.name ?? r.teamId,
    href: `/equipos/${r.teamId}`,
    pj: r.pj,
    pg: r.pg,
    pe: r.pe,
    pp: r.pp,
    gf: r.gf,
    gc: r.gc,
    pts: r.pts,
    form: r.form,
  }))
}

export function projectedBracket(state: ProtoState, leagueId: string): { round: string; matches: BracketMatch[] }[] {
  const league = leagueOf(state, leagueId)
  if (!league) return []
  const rows = standings(state, leagueId)
  const pairs = playoffSeeds(rows, league.qualify)
  const seedOf = (id: string) => rows.findIndex((r) => r.teamId === id) + 1
  const t = (id: string) => state.teams[id]!
  const first = pairs.map(([a, b]) => ({ home: t(a.teamId), away: t(b.teamId), homeSeed: seedOf(a.teamId), awaySeed: seedOf(b.teamId) }))
  const names: Record<number, string> = { 8: "Cuartos de final", 4: "Semifinales", 2: "Final" }
  const out: { round: string; matches: BracketMatch[] }[] = [{ round: names[league.qualify] ?? "Primera ronda", matches: first }]
  // Rondas siguientes por definir: mostramos al mejor sembrado de cada llave como "probable"
  let current: BracketMatch[] = first
  while (current.length > 1) {
    const next: BracketMatch[] = []
    for (let i = 0; i < current.length; i += 2) {
      const a = current[i]!
      const b = current[i + 1]!
      next.push({ home: a.home, away: b.home, homeSeed: a.homeSeed, awaySeed: b.homeSeed })
    }
    out.push({ round: names[next.length * 2] ?? "Ronda", matches: next })
    current = next
  }
  return out
}

export function scorers(state: ProtoState, leagueId: string) {
  const goals = new Map<string, { goals: number; teamId: string; matches: Set<string> }>()
  for (const m of leagueMatches(state, leagueId)) {
    if (m.status === "programado" || m.status === "reprogramado") continue
    for (const e of m.events) {
      if (e.type !== "gol" && e.type !== "penal") continue
      const teamId = e.side === "local" ? m.homeId : m.awayId
      const g = goals.get(e.playerId) ?? { goals: 0, teamId, matches: new Set() }
      g.goals++
      g.matches.add(m.id)
      goals.set(e.playerId, g)
    }
  }
  return [...goals.entries()]
    .map(([pid, g]) => ({
      id: pid,
      name: state.players[pid]?.name ?? "?",
      team: state.teams[g.teamId] as Team,
      goals: g.goals,
      pj: g.matches.size,
    }))
    .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name))
}

export function playerLeagueStats(state: ProtoState, playerId: string, teamId: string) {
  const team = state.teams[teamId]
  const stats = { pj: 0, goles: 0, asistencias: 0, amarillas: 0, rojas: 0, mvp: 0 }
  if (!team) return stats
  for (const m of leagueMatches(state, team.leagueId)) {
    if (!FINISHED.has(m.status) && m.status !== "en-vivo") continue
    const side = m.homeId === teamId ? "local" : m.awayId === teamId ? "visita" : null
    if (!side) continue
    stats.pj++
    for (const e of m.events) {
      if (e.playerId === playerId && (e.type === "gol" || e.type === "penal")) stats.goles++
      if (e.relatedId === playerId && e.type === "gol") stats.asistencias++
      if (e.playerId === playerId && e.type === "amarilla") stats.amarillas++
      if (e.playerId === playerId && e.type === "roja") stats.rojas++
    }
  }
  stats.mvp = Math.floor(stats.goles / 4)
  return stats
}

export function rosterOf(state: ProtoState, teamId: string): RosterPlayer[] {
  const team = state.teams[teamId]
  if (!team) return []
  return team.playerIds.map((pid) => {
    const p = state.players[pid]!
    const s = playerLeagueStats(state, pid, teamId)
    return {
      id: pid,
      name: p.name,
      number: p.number,
      position: p.position,
      status: p.status,
      goals: s.goles,
      yellow: s.amarillas,
      red: s.rojas,
      captain: team.captainId === pid,
    }
  })
}

export function teamsOfPlayer(state: ProtoState, playerId: string) {
  return Object.values(state.teams).filter((t) => t.playerIds.includes(playerId))
}

/** Vista de perfil (<PlayerProfile />) */
export function playerProfile(state: ProtoState, playerId: string): Player | null {
  const p = state.players[playerId]
  if (!p) return null
  const teams = teamsOfPlayer(state, playerId)
  const main = teams[0]
  const stats = main ? playerLeagueStats(state, playerId, main.id) : { pj: 0, goles: 0, asistencias: 0, amarillas: 0, rojas: 0, mvp: 0 }
  const last = main
    ? leagueMatches(state, main.leagueId)
        .filter((m) => FINISHED.has(m.status) && (m.homeId === main.id || m.awayId === main.id))
        .sort((a, b) => b.round - a.round)
        .slice(0, 5)
        .map((m) => {
          const home = m.homeId === main.id
          const gf = home ? m.homeGoals : m.awayGoals
          const gc = home ? m.awayGoals : m.homeGoals
          return {
            rival: state.teams[home ? m.awayId : m.homeId]!.name,
            result: (gf > gc ? "G" : gf < gc ? "P" : "E") as "G" | "E" | "P",
            score: `${gf}-${gc}`,
            goals: m.events.filter((e) => e.playerId === playerId && (e.type === "gol" || e.type === "penal")).length,
          }
        })
    : []
  const positionNames = { POR: "Portero", DEF: "Defensa", MED: "Medio", DEL: "Delantero" }
  return {
    name: p.name,
    position: positionNames[p.position],
    number: p.number,
    foot: "Derecha",
    age: 27,
    stats: { ...stats, pj: Math.max(stats.pj, 1) },
    teams: teams.map((t) => ({ team: t, league: leagueOf(state, t.leagueId)?.name ?? "", number: p.number, position: positionNames[p.position] })),
    lastMatches: last,
  }
}

export function toTimeline(state: ProtoState, match: MatchRec): TimelineEvent[] {
  const name = (id?: string) => {
    if (!id) return undefined
    const n = state.players[id]?.name ?? ""
    const parts = n.split(" ")
    return parts.length > 1 ? `${parts[0]![0]}. ${parts.slice(1).join(" ")}` : n
  }
  return [...match.events]
    .sort((a, b) => a.minute - b.minute)
    .map((e) => ({ minute: e.minute, type: e.type, side: e.side, player: name(e.playerId), related: name(e.relatedId) }))
}

export function shortName(name: string) {
  const parts = name.split(" ")
  return parts.length > 1 ? `${parts[0]![0]}. ${parts[parts.length - 1]}` : name
}

export function timeAgo(at: number, now: number) {
  const s = Math.max(0, Math.floor((now - at) / 1000))
  if (s < 60) return "hace un momento"
  const m = Math.floor(s / 60)
  if (m < 60) return `hace ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? "ayer" : `hace ${d} días`
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]
  const s = new Date(y, m - 1, d).toLocaleDateString("es-MX", opts)
  return s.charAt(0).toUpperCase() + s.slice(1)
}
