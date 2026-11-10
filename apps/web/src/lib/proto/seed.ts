import { roundRobin } from "@kaibil/domain"
import { venues as demoVenues, type PositionCode } from "@/components/demo/data"
import type { EventRec, InstanceConfig, LeagueRec, MatchRec, NotificationRec, PaymentRec, PlayerRec, ProtoState, TeamRec, UserRec } from "./types"

export const STATE_VERSION = 5

export const DEMO_PASSWORD = "demo1234"

// ---------------------------------------------------------------- utilidades

/** Generador pseudoaleatorio con semilla: la demo siempre arranca igual. */
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]
  return toISODate(new Date(y, m - 1, d + days))
}

const weekdayIds = ["D", "L", "M", "X", "J", "V", "S"]

export function weekdayOf(iso: string) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]
  return weekdayIds[new Date(y, m - 1, d).getDay()]!
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

// ---------------------------------------------------------------- catálogos de nombres

const firstNames = ["Diego", "Mateo", "Santiago", "Emiliano", "Leonardo", "Iker", "Sebastián", "Gael", "Rodrigo", "Andrés", "Fernando", "Omar", "Alan", "Brayan", "Ulises", "Isaac", "Joel", "Rafael", "Hugo", "Saúl", "Adrián", "Esteban", "Noé", "Arturo"]
const lastNames = ["García", "Hernández", "Martínez", "López", "González", "Pérez", "Rodríguez", "Sánchez", "Ramírez", "Cruz", "Flores", "Gómez", "Morales", "Vázquez", "Reyes", "Jiménez", "Torres", "Díaz", "Gutiérrez", "Ruiz", "Mendoza", "Aguilar", "Ortiz", "Castillo"]

const positions7: PositionCode[] = ["POR", "DEF", "DEF", "DEF", "MED", "MED", "MED", "DEL", "DEL", "MED"]
const positions11: PositionCode[] = ["POR", "DEF", "DEF", "DEF", "DEF", "MED", "MED", "MED", "MED", "DEL", "DEL", "DEF", "MED", "DEL"]

type TeamSeed = { key: string; name: string; short: string; primary: string; secondary: string; coach: string }

const leagueATeams: TeamSeed[] = [
  { key: "tigres", name: "Tigres FC", short: "TIG", primary: "#ea580c", secondary: "#111827", coach: "Jorge Medina" },
  { key: "leones", name: "Leones", short: "LEO", primary: "#1d4ed8", secondary: "#facc15", coach: "Ana Torres" },
  { key: "realbarrio", name: "Real Barrio", short: "RBA", primary: "#6d28d9", secondary: "#ffffff", coach: "Mario Treviño" },
  { key: "depsur", name: "Deportivo Sur", short: "DSU", primary: "#047857", secondary: "#ffffff", coach: "Lucía Garza" },
  { key: "halcones", name: "Halcones", short: "HAL", primary: "#1f2937", secondary: "#dc2626", coach: "Pedro Salas" },
  { key: "atlnorte", name: "Atlético Norte", short: "ATN", primary: "#dc2626", secondary: "#ffffff", coach: "Iván Rosales" },
  { key: "galacticos", name: "Galácticos", short: "GAL", primary: "#0e7490", secondary: "#fde047", coach: "Raúl Peña" },
  { key: "rayos", name: "Rayos", short: "RAY", primary: "#ca8a04", secondary: "#1e293b", coach: "Óscar Luna" },
  { key: "cometas", name: "Cometas", short: "COM", primary: "#be185d", secondary: "#fdf2f8", coach: "Paola Ibarra" },
  { key: "toros", name: "Toros", short: "TOR", primary: "#7c2d12", secondary: "#fbbf24", coach: "Hugo Cantú" },
]

const leagueBTeams: TeamSeed[] = [
  { key: "pumas", name: "Pumas Kaibil", short: "PUK", primary: "#1e3a8a", secondary: "#c8a04a", coach: "Raúl Castillo" },
  { key: "jaguares", name: "Jaguares", short: "JAG", primary: "#15803d", secondary: "#fde047", coach: "Martín Olvera" },
  { key: "aguilas", name: "Águilas Doradas", short: "AGD", primary: "#a16207", secondary: "#0f172a", coach: "Sergio Mata" },
  { key: "venados", name: "Venados", short: "VEN", primary: "#9a3412", secondary: "#fef3c7", coach: "Felipe Rangel" },
  { key: "lobos", name: "Lobos Grises", short: "LOB", primary: "#475569", secondary: "#f8fafc", coach: "Tomás Elizondo" },
  { key: "delfines", name: "Delfines", short: "DEL", primary: "#0284c7", secondary: "#ffffff", coach: "Ana Saldaña" },
]

const tigresRoster: { name: string; number: number; position: PositionCode; id?: string }[] = [
  { name: "Ricardo Fuentes", number: 1, position: "POR" },
  { name: "Héctor Lozano", number: 4, position: "DEF" },
  { name: "Samuel Rojas", number: 5, position: "DEF" },
  { name: "Bruno Castañeda", number: 3, position: "DEF" },
  { name: "Javier Soto", number: 8, position: "MED" },
  { name: "Emilio Vargas", number: 10, position: "MED" },
  { name: "Luis Ángel Ramírez", number: 9, position: "DEL", id: "p-ramirez" },
  { name: "Kevin Morales", number: 11, position: "DEL" },
  { name: "Tomás Aguilar", number: 17, position: "MED" },
  { name: "Daniel Ponce", number: 7, position: "MED" },
]

// ---------------------------------------------------------------- generación

function makeTeams(
  leagueId: string,
  seeds: TeamSeed[],
  positions: PositionCode[],
  players: Record<string, PlayerRec>,
  rand: () => number,
): TeamRec[] {
  return seeds.map((s, ti) => {
    const id = `${leagueId}-${s.key}`
    const roster =
      s.key === "tigres"
        ? tigresRoster
        : positions.map((position, i) => ({
            name: `${firstNames[(ti * 7 + i * 3) % firstNames.length]} ${lastNames[(ti * 5 + i * 7) % lastNames.length]}`,
            number: i === 0 ? 1 : [2, 3, 4, 5, 6, 8, 10, 7, 9, 11, 14, 15, 17, 19][i - 1] ?? i + 1,
            position,
            id: undefined,
          }))
    const playerIds = roster.map((r, i) => {
      const pid = r.id ?? `${id}-p${i}`
      players[pid] = {
        id: pid,
        name: r.name,
        number: r.number,
        position: r.position,
        status: "activo",
        birthDate: `${String(1 + Math.floor(rand() * 27)).padStart(2, "0")}/${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}/${1988 + Math.floor(rand() * 16)}`,
      }
      return pid
    })
    return {
      id,
      leagueId,
      name: s.name,
      short: s.short,
      primary: s.primary,
      secondary: s.secondary,
      coach: s.coach,
      playerIds,
      captainId: playerIds[1],
      formation: positions.length > 10 ? "11v11 1-4-4-2" : "7v7 1-3-2-1",
      lineup: [],
    }
  })
}

function goalCount(rand: () => number) {
  const r = rand()
  return r < 0.22 ? 0 : r < 0.5 ? 1 : r < 0.75 ? 2 : r < 0.9 ? 3 : r < 0.97 ? 4 : 5
}

function pickScorer(team: TeamRec, players: Record<string, PlayerRec>, rand: () => number) {
  const weighted = team.playerIds.flatMap((pid) => {
    const p = players[pid]!
    const w = p.id === "p-ramirez" ? 7 : p.position === "DEL" ? 4 : p.position === "MED" ? 2 : p.position === "DEF" ? 1 : 0
    return Array.from({ length: w }, () => pid)
  })
  return weighted[Math.floor(rand() * weighted.length)]!
}

export function playMatch(m: MatchRec, teams: Record<string, TeamRec>, players: Record<string, PlayerRec>, rand: () => number, halfLength: number) {
  const home = teams[m.homeId]!
  const away = teams[m.awayId]!
  const hg = goalCount(rand)
  const ag = goalCount(rand)
  const events: EventRec[] = []
  const minute = () => 1 + Math.floor(rand() * halfLength * 2)
  for (let i = 0; i < hg; i++) events.push({ id: uid("e"), minute: minute(), type: "gol", side: "local", playerId: pickScorer(home, players, rand) })
  for (let i = 0; i < ag; i++) events.push({ id: uid("e"), minute: minute(), type: "gol", side: "visita", playerId: pickScorer(away, players, rand) })
  for (const [team, side] of [[home, "local"], [away, "visita"]] as const) {
    const yellows = Math.floor(rand() * 3)
    for (let i = 0; i < yellows; i++) {
      const pid = team.playerIds[1 + Math.floor(rand() * (team.playerIds.length - 1))]!
      events.push({ id: uid("e"), minute: minute(), type: "amarilla", side, playerId: pid })
    }
  }
  events.sort((a, b) => a.minute - b.minute)
  return { ...m, homeGoals: hg, awayGoals: ag, events, status: "validado" as const, period: "FIN" as const, signed: true }
}

function buildLeague(
  league: Omit<LeagueRec, "teamIds" | "totalRounds">,
  referees: string[],
  teams: TeamRec[],
  firstDate: string,
  daysBetweenRounds: number,
): { league: LeagueRec; matches: MatchRec[] } {
  const teamIds = teams.map((t) => t.id)
  const pairings = roundRobin(teamIds, { doubleRound: league.doubleRound })
  const totalRounds = Math.max(...pairings.map((p) => p.round))
  const slots = league.times.flatMap((time) => league.fields.map((field) => ({ time, field })))
  const matches: MatchRec[] = []
  for (let r = 1; r <= totalRounds; r++) {
    pairings
      .filter((p) => p.round === r)
      .forEach((p, i) => {
        const slot = slots[i % slots.length]!
        matches.push({
          id: `${league.id}-r${r}-${i}`,
          leagueId: league.id,
          round: r,
          phase: "regular",
          homeId: p.home,
          awayId: p.away,
          date: addDays(firstDate, (r - 1) * daysBetweenRounds),
          time: slot.time,
          field: slot.field,
          status: "programado",
          period: "previo",
          homeGoals: 0,
          awayGoals: 0,
          events: [],
          checkIn: { home: [], away: [] },
          refereeId: referees[i % referees.length]!,
          signed: false,
        })
      })
  }
  return { league: { ...league, teamIds, totalRounds }, matches }
}

/** Estado inicial de la demo, con fechas relativas a hoy. */
export function createSeed(now = new Date()): ProtoState {
  const rand = rng(20261110)
  const today = toISODate(now)
  const players: Record<string, PlayerRec> = {}

  // Liga A: entre semana, 10 equipos, una vuelta, hoy se juega la jornada 8
  const teamsA = makeTeams("a", leagueATeams, positions7, players, rand)
  const { league: leagueA, matches: matchesA } = buildLeague(
    {
      id: "a",
      name: "Liga Nocturna 7v7",
      modality: "7v7",
      season: "Apertura 2026",
      venueId: "tkt",
      doubleRound: false,
      qualify: 4,
      relegate: 2,
      category: "Varonil libre",
      discipline: { yellowsForSuspension: 3, redGames: 1 },
      points: { win: 3, draw: 1, loss: 0 },
      days: [weekdayOf(today)],
      fields: ["Cancha 1", "Cancha 2"],
      times: ["19:00", "20:00", "21:00"],
    },
    REFEREES,
    teamsA,
    addDays(today, -7 * 7),
    7,
  )

  // Liga B: domingos, 11v11, 6 equipos, ida y vuelta
  const teamsB = makeTeams("b", leagueBTeams, positions11, players, rand)
  const nextSunday = addDays(today, (7 - now.getDay()) % 7 || 7)
  const { league: leagueB, matches: matchesB } = buildLeague(
    {
      id: "b",
      name: "Liga Dominical 11v11",
      modality: "11v11",
      season: "Apertura 2026",
      venueId: "udn",
      doubleRound: true,
      qualify: 4,
      relegate: 1,
      category: "Varonil libre",
      discipline: { yellowsForSuspension: 5, redGames: 1 },
      points: { win: 3, draw: 1, loss: 0 },
      days: ["D"],
      fields: ["Campo A"],
      times: ["08:00", "10:00", "12:00"],
    },
    REFEREES,
    teamsB,
    addDays(nextSunday, -7 * 4),
    7,
  )

  // Luis Ángel Ramírez también juega en Pumas Kaibil (otra liga): permitido
  const pumas = teamsB.find((t) => t.id === "b-pumas")!
  pumas.playerIds.splice(9, 1, "p-ramirez")

  const teams: Record<string, TeamRec> = Object.fromEntries([...teamsA, ...teamsB].map((t) => [t.id, t]))

  let matches = [...matchesA, ...matchesB].map((m) => {
    const isPast = m.date < today
    return isPast ? playMatch(m, teams, players, rand, m.leagueId === "a" ? 25 : 45) : m
  })

  // Jornada de hoy en la liga A: un partido ya va en vivo, otro le toca a Carlos Ruiz con Tigres
  const todayA = matches.filter((m) => m.leagueId === "a" && m.date === today)
  const live = todayA.find((m) => !m.homeId.endsWith("tigres") && !m.awayId.endsWith("tigres"))
  const tigresMatch = todayA.find((m) => m.homeId.endsWith("tigres") || m.awayId.endsWith("tigres"))
  matches = matches.map((m) => {
    if (live && m.id === live.id) {
      const home = teams[m.homeId]!
      return {
        ...m,
        status: "en-vivo",
        period: "2T",
        periodStartedAt: now.getTime() - 9 * 60_000,
        homeGoals: 1,
        awayGoals: 0,
        refereeId: "u-miguel",
        checkIn: { home: home.playerIds.slice(0, 8), away: teams[m.awayId]!.playerIds.slice(0, 8) },
        events: [{ id: uid("e"), minute: 18, type: "gol", side: "local", playerId: pickScorer(home, players, rand) }],
      }
    }
    if (tigresMatch && m.id === tigresMatch.id) return { ...m, refereeId: "u-carlos" }
    return m
  })

  // Un suspendido por roja de la jornada pasada
  players[teamsA[0]!.playerIds[2]!]!.status = "suspendido"
  players[teamsA[0]!.playerIds[2]!]!.suspendedGames = 1
  players[teamsA[0]!.playerIds[8]!]!.status = "pendiente"
  players[teamsA[0]!.playerIds[5]!]!.status = "lesionado"

  const nowMs = now.getTime()
  const tm = tigresMatch ? `${tigresMatch.time} en la ${tigresMatch.field}` : ""
  const notifications: NotificationRec[] = [
    { id: uid("n"), title: "Hoy juegas", body: `Tigres FC tiene partido hoy a las ${tm}.`, at: nowMs - 5 * 60_000, unread: true, kind: "partido", href: tigresMatch ? `/partidos/${tigresMatch.id}` : undefined, roles: ["dt", "jugador"], teamIds: ["a-tigres"] },
    { id: uid("n"), title: "Partido asignado", body: `Arbitras el partido de Tigres FC a las ${tm}.`, at: nowMs - 30 * 60_000, unread: true, kind: "partido", href: tigresMatch ? `/partidos/${tigresMatch.id}` : undefined, roles: ["arbitro"], userIds: ["u-carlos"] },
    { id: uid("n"), title: "Samuel Rojas suspendido", body: "Tarjeta roja en la jornada 7. No puede jugar la jornada 8.", at: nowMs - 26 * 3600_000, unread: false, kind: "aviso", roles: ["dt", "admin"], teamIds: ["a-tigres"] },
    { id: uid("n"), title: "Cédulas pendientes", body: "La jornada 8 se juega hoy: 5 partidos por registrar.", at: nowMs - 2 * 3600_000, unread: true, kind: "aviso", href: "/en-vivo", roles: ["admin"] },
  ]

  // Cuentas: admin, árbitros, un DT por equipo y el jugador de la demo
  const users: UserRec[] = [
    user("u-admin", "Adrián Olvera", ["admin"], nowMs),
    user("u-carlos", "Carlos Ruiz", ["arbitro"], nowMs),
    user("u-miguel", "Miguel Ángel Treviño", ["arbitro"], nowMs),
    user("u-luis", "Luis Ángel Ramírez", ["jugador"], nowMs, { playerId: "p-ramirez" }),
  ]
  for (const t of Object.values(teams)) {
    const id = t.id === "a-tigres" ? "u-jorge" : `u-${t.id}`
    users.push(user(id, t.coach, ["dt"], nowMs, { teamIds: [t.id] }))
    t.coachId = id
  }

  const tomas = teamsA[0]!.playerIds[8]!
  const config = defaultConfig(true)

  // Pagos: inscripción por equipo y arbitraje por partido jugado
  const payments: PaymentRec[] = []
  const pending = new Set(["a-halcones", "b-venados"])
  const overdue = new Set(["a-cometas"])
  for (const t of Object.values(teams)) {
    const league = t.leagueId === "a" ? leagueA : leagueB
    const first = matches.find((m) => m.leagueId === league.id)!.date
    payments.push({
      id: uid("pay"),
      teamId: t.id,
      concept: `Inscripción ${league.season}`,
      amount: config.fees.inscripcion,
      date: addDays(first, -7),
      status: overdue.has(t.id) ? "vencido" : pending.has(t.id) ? "pendiente" : "pagado",
      method: overdue.has(t.id) || pending.has(t.id) ? undefined : "transferencia",
    })
  }
  const lastRound = (leagueId: string) => Math.max(...matches.filter((m) => m.leagueId === leagueId && m.status === "validado").map((m) => m.round))
  for (const m of matches.filter((x) => x.status === "validado")) {
    for (const teamId of [m.homeId, m.awayId]) {
      const recent = m.round === lastRound(m.leagueId) && (teamId.endsWith("tigres") || teamId.endsWith("rayos") || teamId.endsWith("lobos"))
      payments.push({ id: uid("pay"), teamId, concept: `Arbitraje jornada ${m.round}`, amount: config.fees.arbitraje, date: m.date, status: recent ? "pendiente" : "pagado", method: recent ? undefined : "efectivo" })
    }
  }
  payments.push({ id: uid("pay"), teamId: "a-tigres", concept: "Multa por tarjeta roja (Samuel Rojas)", amount: config.fees.roja, date: addDays(today, -1), status: "pendiente" })

  return {
    version: STATE_VERSION,
    config,
    users,
    invites: [
      { code: "TIG-2026", name: players[tomas]!.name, contact: "81 2345 6789", role: "jugador", teamId: "a-tigres", playerId: tomas, createdAt: nowMs - 3 * 3600_000, createdBy: "Jorge Medina" },
    ],
    venues: structuredClone(demoVenues),
    blocks: [{ id: uid("b"), venueId: "tkt", field: "Cancha 4", date: addDays(today, 2), reason: "Cambio de pasto sintético" }],
    leagues: [leagueA, leagueB],
    teams,
    players,
    matches,
    notifications,
    sanctions: [
      { id: uid("s"), playerId: teamsA[0]!.playerIds[2]!, teamId: "a-tigres", kind: "roja", games: 1, reason: "Tarjeta roja directa en la jornada 7", at: nowMs - 26 * 3600_000, active: true },
    ],
    adjustments: [],
    payments,
    activity: [
      { id: uid("a"), who: "Sistema", action: "suspendió a Samuel Rojas por tarjeta roja", detail: "1 partido", at: nowMs - 26 * 3600_000 },
      { id: uid("a"), who: "Carlos Ruiz", action: "cerró la cédula de la jornada 7", detail: "5 partidos", at: nowMs - 27 * 3600_000 },
    ],
  }
}

const REFEREES = ["u-carlos", "u-miguel"]

function slug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(" ")
    .slice(0, 2)
    .join(".")
}

function user(id: string, name: string, roles: UserRec["roles"], at: number, extra: Partial<UserRec> = {}): UserRec {
  const n = Array.from(id).reduce((a, c) => a + c.charCodeAt(0), 0)
  return {
    id,
    name,
    email: `${slug(name)}@lastkt.mx`,
    phone: `81 ${String(1000 + (n * 37) % 9000)} ${String(1000 + (n * 91) % 9000)}`,
    password: DEMO_PASSWORD,
    roles,
    teamIds: [],
    active: true,
    createdAt: at - 60 * 86_400_000,
    prefs: { whatsapp: true, email: true, push: false },
    ...extra,
  }
}

export function defaultConfig(setupDone: boolean): InstanceConfig {
  return {
    setupDone,
    name: setupDone ? "Las TKT" : "",
    short: setupDone ? "LT" : "",
    brand: "rojo",
    city: "Monterrey, N.L.",
    contactEmail: setupDone ? "contacto@lastkt.mx" : "",
    contactPhone: setupDone ? "81 8000 1450" : "",
    timezone: "America/Monterrey",
    currency: "MXN",
    package: "pro",
    modules: { envivo: true, liguilla: true, pagos: true, estadisticas: true },
    fees: { inscripcion: 1800, arbitraje: 250, roja: 200, amarilla: 50 },
  }
}

/** Instancia recién instalada: sin datos, pide el asistente de primer arranque. */
export function createEmptyState(): ProtoState {
  return {
    version: STATE_VERSION,
    config: defaultConfig(false),
    users: [],
    invites: [],
    venues: [],
    blocks: [],
    leagues: [],
    teams: {},
    players: {},
    matches: [],
    notifications: [],
    activity: [],
    sanctions: [],
    adjustments: [],
    payments: [],
  }
}

/** Código corto para invitaciones, p. ej. "TIG-4821". */
export function inviteCode(prefix: string) {
  return `${prefix}-${String(Math.floor(1000 + Math.random() * 9000))}`
}
