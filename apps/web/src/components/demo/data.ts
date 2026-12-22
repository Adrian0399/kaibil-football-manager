// Datos de ejemplo para el laboratorio de UI. Se reemplazan por la API.

export type Team = {
  id: string
  name: string
  short: string
  primary: string
  secondary: string
}

export const teams = {
  tigres: { id: "tigres", name: "Tigres FC", short: "TIG", primary: "#ea580c", secondary: "#111827" },
  leones: { id: "leones", name: "Leones", short: "LEO", primary: "#1d4ed8", secondary: "#facc15" },
  realBarrio: { id: "real-barrio", name: "Real Barrio", short: "RBA", primary: "#6d28d9", secondary: "#ffffff" },
  depSur: { id: "dep-sur", name: "Deportivo Sur", short: "DSU", primary: "#047857", secondary: "#ffffff" },
  halcones: { id: "halcones", name: "Halcones", short: "HAL", primary: "#1f2937", secondary: "#dc2626" },
  atlNorte: { id: "atl-norte", name: "Atlético Norte", short: "ATN", primary: "#dc2626", secondary: "#ffffff" },
  galacticos: { id: "galacticos", name: "Galácticos", short: "GAL", primary: "#0e7490", secondary: "#fde047" },
  pumas: { id: "pumas", name: "Pumas Kaibil", short: "PUK", primary: "#1e3a8a", secondary: "#c8a04a" },
} satisfies Record<string, Team>

export type PlayerTeam = {
  team: Team
  league: string
  number: number
  position: string
}

export type Player = {
  name: string
  nickname?: string
  position: string
  number: number
  foot?: "Derecha" | "Izquierda" | "Ambas"
  /** Solo la ve el propio jugador y el administrador */
  age?: number
  photo?: string
  stats: { pj: number; goles: number; asistencias: number; amarillas: number; rojas: number; mvp: number }
  teams: PlayerTeam[]
  lastMatches: { rival: string; result: "G" | "E" | "P"; score: string; goals: number }[]
}

export const player: Player = {
  name: "Luis Ángel Ramírez",
  nickname: "El Tanque",
  position: "Delantero centro",
  number: 9,
  foot: "Derecha",
  age: 27,
  stats: { pj: 9, goles: 14, asistencias: 5, amarillas: 2, rojas: 0, mvp: 4 },
  teams: [
    { team: teams.tigres, league: "Liga Sabatina 7v7", number: 9, position: "Delantero" },
    { team: teams.pumas, league: "Liga Dominical 11v11", number: 19, position: "Extremo" },
  ],
  lastMatches: [
    { rival: "Leones", result: "G", score: "3-1", goals: 2 },
    { rival: "Real Barrio", result: "E", score: "2-2", goals: 1 },
    { rival: "Halcones", result: "G", score: "4-0", goals: 3 },
    { rival: "Deportivo Sur", result: "P", score: "0-1", goals: 0 },
    { rival: "Galácticos", result: "G", score: "2-1", goals: 1 },
  ],
}

export type TeamSummary = {
  team: Team
  league: string
  modality: string
  position: number
  points: number
  dg: number
  coach: string
  players: number
  form: ("G" | "E" | "P")[]
}

export const teamSummaries: TeamSummary[] = [
  { team: teams.tigres, league: "Liga Sabatina", modality: "7v7", position: 1, points: 22, dg: 15, coach: "Jorge Medina", players: 14, form: ["G", "G", "E", "G", "G"] },
  { team: teams.leones, league: "Liga Sabatina", modality: "7v7", position: 2, points: 20, dg: 11, coach: "Ana Torres", players: 12, form: ["G", "E", "G", "G", "P"] },
  { team: teams.pumas, league: "Liga Dominical", modality: "11v11", position: 5, points: 15, dg: 1, coach: "Raúl Castillo", players: 22, form: ["P", "G", "G", "E", "G"] },
  { team: teams.halcones, league: "Liga Sabatina", modality: "7v7", position: 11, points: 5, dg: -12, coach: "Pedro Salas", players: 11, form: ["P", "P", "E", "P", "G"] },
]

export const scorers = [
  { name: "Luis Ángel Ramírez", team: teams.tigres, goals: 14, pj: 9 },
  { name: "Marco Villegas", team: teams.leones, goals: 11, pj: 9 },
  { name: "Daniel Ortiz", team: teams.realBarrio, goals: 9, pj: 8 },
  { name: "Erick Navarro", team: teams.depSur, goals: 8, pj: 9 },
  { name: "Iván Cruz", team: teams.galacticos, goals: 7, pj: 9 },
  { name: "Óscar Peña", team: teams.atlNorte, goals: 6, pj: 7 },
]

export type CalendarMatch = {
  id?: string
  date: string // YYYY-MM-DD
  time: string
  field: string
  home: Team
  away: Team
  score?: string
}

export const calendarMatches: CalendarMatch[] = [
  { date: "2026-11-07", time: "17:00", field: "Cancha 1", home: teams.tigres, away: teams.halcones, score: "4-0" },
  { date: "2026-11-07", time: "17:00", field: "Cancha 2", home: teams.leones, away: teams.galacticos, score: "2-1" },
  { date: "2026-11-07", time: "18:00", field: "Cancha 1", home: teams.realBarrio, away: teams.depSur, score: "2-2" },
  { date: "2026-11-07", time: "18:00", field: "Cancha 2", home: teams.atlNorte, away: teams.pumas, score: "1-3" },
  { date: "2026-11-10", time: "20:00", field: "Cancha 3", home: teams.pumas, away: teams.depSur },
  { date: "2026-11-10", time: "21:00", field: "Cancha 3", home: teams.galacticos, away: teams.halcones },
  { date: "2026-11-14", time: "17:00", field: "Cancha 1", home: teams.tigres, away: teams.leones },
  { date: "2026-11-14", time: "17:00", field: "Cancha 2", home: teams.realBarrio, away: teams.atlNorte },
  { date: "2026-11-14", time: "18:00", field: "Cancha 1", home: teams.depSur, away: teams.galacticos },
  { date: "2026-11-14", time: "18:00", field: "Cancha 2", home: teams.halcones, away: teams.pumas },
  { date: "2026-11-15", time: "10:00", field: "Unidad Deportiva Norte", home: teams.pumas, away: teams.atlNorte },
  { date: "2026-11-21", time: "17:00", field: "Cancha 1", home: teams.leones, away: teams.realBarrio },
  { date: "2026-11-21", time: "18:00", field: "Cancha 2", home: teams.galacticos, away: teams.tigres },
  { date: "2026-11-28", time: "17:00", field: "Cancha 1", home: teams.tigres, away: teams.depSur },
]

// ---------------------------------------------------------------- Plantel

export type PlayerStatus = "activo" | "suspendido" | "lesionado" | "pendiente"
export type PositionCode = "POR" | "DEF" | "MED" | "DEL"

export type RosterPlayer = {
  id: string
  name: string
  number: number
  position: PositionCode
  status: PlayerStatus
  goals: number
  yellow: number
  red: number
  captain?: boolean
}

export const roster: RosterPlayer[] = [
  { id: "p1", name: "Ricardo Fuentes", number: 1, position: "POR", status: "activo", goals: 0, yellow: 0, red: 0 },
  { id: "p2", name: "Héctor Lozano", number: 4, position: "DEF", status: "activo", goals: 1, yellow: 2, red: 0, captain: true },
  { id: "p3", name: "Samuel Rojas", number: 5, position: "DEF", status: "suspendido", goals: 0, yellow: 3, red: 1 },
  { id: "p4", name: "Bruno Castañeda", number: 3, position: "DEF", status: "activo", goals: 0, yellow: 1, red: 0 },
  { id: "p5", name: "Javier Soto", number: 8, position: "MED", status: "activo", goals: 4, yellow: 0, red: 0 },
  { id: "p6", name: "Emilio Vargas", number: 10, position: "MED", status: "lesionado", goals: 3, yellow: 1, red: 0 },
  { id: "p7", name: "Luis Ángel Ramírez", number: 9, position: "DEL", status: "activo", goals: 14, yellow: 2, red: 0 },
  { id: "p8", name: "Kevin Morales", number: 11, position: "DEL", status: "activo", goals: 2, yellow: 0, red: 0 },
  { id: "p9", name: "Tomás Aguilar", number: 17, position: "MED", status: "pendiente", goals: 0, yellow: 0, red: 0 },
]

export const positionNames: Record<PositionCode, string> = {
  POR: "Portero",
  DEF: "Defensa",
  MED: "Medio",
  DEL: "Delantero",
}

// ---------------------------------------------------------------- Sedes y canchas

export type Surface = "sintetico" | "cemento" | "natural" | "duela"

export type Field = {
  id: string
  name: string
  surface: Surface
  modalities: string[]
  lights: boolean
  roofed: boolean
}

export type Venue = {
  id: string
  name: string
  address: string
  hours: string
  services: ("estacionamiento" | "vestidores" | "baños" | "iluminacion" | "cafeteria")[]
  fields: Field[]
  mapsUrl: string
}

export const venues: Venue[] = [
  {
    id: "tkt",
    name: "Complejo Las TKT",
    address: "Av. Las Torres 1450, Col. Industrial, Monterrey, N.L.",
    hours: "Lunes a domingo, 8:00 a 23:00",
    services: ["estacionamiento", "vestidores", "baños", "iluminacion", "cafeteria"],
    mapsUrl: "https://maps.google.com/?q=25.6866,-100.3161",
    fields: [
      { id: "c1", name: "Cancha 1", surface: "sintetico", modalities: ["7v7"], lights: true, roofed: false },
      { id: "c2", name: "Cancha 2", surface: "sintetico", modalities: ["7v7"], lights: true, roofed: false },
      { id: "c3", name: "Cancha 3", surface: "sintetico", modalities: ["5v5", "6v6"], lights: true, roofed: true },
      { id: "c4", name: "Cancha 4", surface: "cemento", modalities: ["5v5", "6v6"], lights: true, roofed: true },
    ],
  },
  {
    id: "udn",
    name: "Unidad Deportiva Norte",
    address: "Calle Río Bravo s/n, San Nicolás de los Garza, N.L.",
    hours: "Sábados y domingos, 7:00 a 15:00",
    services: ["estacionamiento", "baños"],
    mapsUrl: "https://maps.google.com/?q=25.7441,-100.3022",
    fields: [{ id: "n1", name: "Campo A", surface: "natural", modalities: ["11v11"], lights: false, roofed: false }],
  },
]

// Ocupación de un día en Las TKT: 4 canchas x 4 horarios, 2 ligas
export const occupancy = {
  date: "Sábado 14 de noviembre",
  slots: ["17:00", "18:00", "19:00", "20:00"],
  fields: ["Cancha 1", "Cancha 2", "Cancha 3", "Cancha 4"],
  leagues: {
    a: { name: "Liga Sabatina 7v7" },
    b: { name: "Liga Rápida 6v6" },
  },
  // [cancha][horario] = liga | null
  grid: [
    ["a", "a", "a", "a"],
    ["a", "a", "a", null],
    ["b", "b", "b", "b"],
    ["b", "b", null, "b"],
  ] as ("a" | "b" | null)[][],
}

// ---------------------------------------------------------------- Eventos de partido

export type MatchEventType = "gol" | "autogol" | "penal" | "amarilla" | "roja" | "azul" | "cambio" | "medio-tiempo"

export type TimelineEvent = {
  /** null: capturado al final, sin minuto */
  minute: number | null
  type: MatchEventType
  side: "local" | "visita"
  player?: string
  related?: string
}

export const timeline: TimelineEvent[] = [
  { minute: 6, type: "gol", side: "local", player: "L. Ramírez", related: "J. Soto" },
  { minute: 14, type: "amarilla", side: "visita", player: "M. Villegas" },
  { minute: 19, type: "gol", side: "visita", player: "M. Villegas" },
  { minute: 25, type: "medio-tiempo", side: "local" },
  { minute: 28, type: "cambio", side: "local", player: "K. Morales", related: "E. Vargas" },
  { minute: 33, type: "penal", side: "local", player: "L. Ramírez" },
  { minute: 41, type: "roja", side: "visita", player: "A. Treviño" },
  { minute: 47, type: "gol", side: "local", player: "J. Soto" },
]

// ---------------------------------------------------------------- Liguilla

export type BracketMatch = {
  home: Team
  away: Team
  homeGoals?: number
  awayGoals?: number
  homePens?: number
  awayPens?: number
  homeSeed: number
  awaySeed: number
  /** Cuándo se juega el partido pendiente (p. ej. "Domingo 20 de diciembre, 08:00") */
  when?: string
}

export const bracket: { round: string; matches: BracketMatch[] }[] = [
  {
    round: "Cuartos de final",
    matches: [
      { home: teams.tigres, away: teams.pumas, homeSeed: 1, awaySeed: 8, homeGoals: 3, awayGoals: 1 },
      { home: teams.halcones, away: teams.depSur, homeSeed: 4, awaySeed: 5, homeGoals: 2, awayGoals: 2, homePens: 3, awayPens: 4 },
      { home: teams.leones, away: teams.galacticos, homeSeed: 2, awaySeed: 7, homeGoals: 2, awayGoals: 0 },
      { home: teams.realBarrio, away: teams.atlNorte, homeSeed: 3, awaySeed: 6, homeGoals: 1, awayGoals: 2 },
    ],
  },
  {
    round: "Semifinales",
    matches: [
      { home: teams.tigres, away: teams.depSur, homeSeed: 1, awaySeed: 5, homeGoals: 2, awayGoals: 1 },
      { home: teams.leones, away: teams.atlNorte, homeSeed: 2, awaySeed: 6, homeGoals: 3, awayGoals: 3, homePens: 5, awayPens: 4 },
    ],
  },
  {
    round: "Final",
    matches: [{ home: teams.tigres, away: teams.leones, homeSeed: 1, awaySeed: 2, when: "Sábado 28 de noviembre, 18:00" }],
  },
]

// ---------------------------------------------------------------- Administración

export const suspensions = [
  { player: "Samuel Rojas", team: teams.tigres, reason: "Tarjeta roja directa", games: 2, remaining: 1 },
  { player: "Alan Treviño", team: teams.leones, reason: "Acumulación de 5 amarillas", games: 1, remaining: 1 },
  { player: "Diego Ibarra", team: teams.halcones, reason: "Agresión al árbitro", games: 6, remaining: 4 },
]

export const payments = [
  { concept: "Inscripción Apertura 2026", amount: 3500, status: "pagado" as const, date: "2 sep" },
  { concept: "Arbitraje jornada 8", amount: 450, status: "pagado" as const, date: "31 oct" },
  { concept: "Arbitraje jornada 9", amount: 450, status: "pendiente" as const, date: "7 nov" },
  { concept: "Multa: tarjeta roja S. Rojas", amount: 200, status: "vencido" as const, date: "1 nov" },
]

export const activity = [
  { who: "Admin Las TKT", action: "corrigió el resultado de Tigres vs Halcones", detail: "3-0 → 4-0", when: "hace 12 min" },
  { who: "Árbitro Carlos Ruiz", action: "cerró la cédula de Leones vs Galácticos", detail: "2-1", when: "hace 1 h" },
  { who: "DT Ana Torres", action: "inscribió a 2 jugadores en Leones", detail: "Plantel: 12", when: "hace 3 h" },
  { who: "Sistema", action: "suspendió a Samuel Rojas por tarjeta roja", detail: "2 partidos", when: "ayer" },
]

export const notifications = [
  { title: "Tu partido es mañana", body: "Tigres FC vs Leones, sábado 17:00 en la Cancha 1.", when: "hace 5 min", unread: true, kind: "partido" as const },
  { title: "Cambio de horario", body: "Halcones vs Pumas pasa de las 18:00 a las 19:00 por lluvia.", when: "hace 2 h", unread: true, kind: "aviso" as const },
  { title: "Resultado final", body: "Tigres FC 4-0 Halcones. Anotaste 3 goles.", when: "ayer", unread: false, kind: "resultado" as const },
]
