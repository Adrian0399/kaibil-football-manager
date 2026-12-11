/**
 * Seed de Las TKT: la operación completa de una semana en el Complejo Las TKT, cargada a través de la propia API
 * (como lo haría un administrador). Temporadas publicadas que arrancan el lunes siguiente, sin partidos jugados.
 *
 * Uso: con la API corriendo y una base vacía →  pnpm --filter @kaibil/api seed:tkt
 *
 * 4 canchas y 20 ligas 7v7:
 * - Lunes a viernes, 2 ligas por noche: 2da fuerza a las 7:00 y 7:50 pm, 1ra fuerza a las 9:40 y 10:30 pm.
 *   Martes femenil; miércoles infantil Sub 13 (7:00 pm) y Sub 15 (9:40 pm).
 * - Sábado mañana: infantil Sub 9 (8:00, 8:50), Sub 11 (9:40, 10:30) y femenil (11:40 am, 12:30 pm).
 * - Sábado tarde (6:00 a 10:10 pm): 4 ligas de cupo 16 con 15, 13, 12 y 10 equipos. Comparten las 24 casillas
 *   (6 horarios × 4 canchas) y juntas necesitan 7 + 6 + 6 + 5 = 24 partidos por semana.
 * - Domingo: 1ra fuerza 16/16 (8:00, 8:50), 2da fuerza 24/24 (9:40, 10:30, 11:40) y 3ra fuerza 19 de 24
 *   (12:30, 1:20 y 2:10 pm). Con solo hasta las 12:30 no caben los 29 partidos por jornada.
 * 14 ligas llenas (16/16), 4 incompletas (descansos) y 2 de cupo 24.
 *
 * 2 administradores, 6 árbitros con un día de descanso cada uno (lunes a sábado; el domingo trabajan todos),
 * DT con varios equipos en la misma liga y en ligas distintas, y jugadores en equipos de ligas distintas.
 */
import postgres from "postgres"
import sharp from "sharp"

const API = process.env.API_URL ?? "http://localhost:4000"
const ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000"
const PASSWORD = "demo1234"
const CONCURRENCY = 8

class Client {
  cookies = new Map<string, string>()
  async req<T = any>(method: string, path: string, body?: unknown, raw?: { data: Buffer; type: string }): Promise<T> {
    const headers: Record<string, string> = { origin: ORIGIN }
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ")
    let payload: FormData | string | undefined
    if (raw) {
      const form = new FormData()
      form.append("file", new Blob([new Uint8Array(raw.data)], { type: raw.type }), "foto.jpg")
      payload = form
    } else if (body !== undefined) {
      headers["content-type"] = "application/json"
      payload = JSON.stringify(body)
    }
    const res = await fetch(API + path, { method, headers, body: payload })
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";")
      const [k, ...v] = kv!.split("=")
      this.cookies.set(k!, v.join("="))
    }
    const text = await res.text()
    const data = text ? JSON.parse(text) : undefined
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`)
    return data as T
  }
  get = <T = any>(p: string) => this.req<T>("GET", p)
  post = <T = any>(p: string, b: unknown = {}) => this.req<T>("POST", p, b)
  patch = <T = any>(p: string, b: unknown) => this.req<T>("PATCH", p, b)
  put = <T = any>(p: string, b: unknown) => this.req<T>("PUT", p, b)
}

// ---------------------------------------------------------------- utilidades

const pad = (n: number) => String(n).padStart(2, "0")
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
let seed = 20261118
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!
const shuffle = <T>(xs: T[]) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[xs[i], xs[j]] = [xs[j]!, xs[i]!]
  }
  return xs
}
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "")

/** Corre `fn` sobre `items` con `n` tareas a la vez. */
async function pool<T>(items: T[], n: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        await fn(items[i]!, i)
      }
    }),
  )
}

const today = new Date()
/** Fecha de nacimiento para alguien que en `ref` (inicio de la temporada) tiene exactamente `age` años. */
function birthFor(age: number, ref = today) {
  const d = new Date(ref.getFullYear() - age, ref.getMonth() - 1 - Math.floor(rand() * 9), 1 + Math.floor(rand() * 27))
  return iso(d)
}

const photos = new Map<string, Buffer>()
async function photo(color: string) {
  if (!photos.has(color)) {
    const hex = parseInt(color.slice(1), 16)
    photos.set(
      color,
      await sharp({ create: { width: 480, height: 480, channels: 3, background: { r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 } } })
        .composite([{ input: Buffer.from(`<svg width="480" height="480"><circle cx="240" cy="190" r="95" fill="#ffffff" fill-opacity="0.85"/><rect x="95" y="300" width="290" height="180" rx="140" fill="#ffffff" fill-opacity="0.85"/></svg>`) }])
        .jpeg()
        .toBuffer(),
    )
  }
  return photos.get(color)!
}

// ---------------------------------------------------------------- nombres

const men = ["Diego", "Mateo", "Santiago", "Emiliano", "Leonardo", "Iker", "Sebastián", "Gael", "Rodrigo", "Andrés", "Fernando", "Omar", "Alan", "Brayan", "Ulises", "Isaac", "Joel", "Rafael", "Hugo", "Saúl", "Daniel", "Alejandro", "Eduardo", "Ricardo", "Arturo", "Manuel", "Francisco", "Raúl", "Ernesto", "Iván", "Adrián", "Gerardo", "Mauricio", "Jesús", "Aldo", "Kevin", "Erick", "Jonathan", "Cristian", "Abraham"]
const women = ["Valeria", "Ximena", "Daniela", "Fernanda", "Sofía", "Camila", "Regina", "Renata", "Andrea", "Mariana", "Paola", "Karla", "Alejandra", "Gabriela", "Natalia", "Diana", "Brenda", "Lucía", "Jimena", "Monserrat", "Itzel", "Abril", "Melissa", "Ana Paula", "Vanessa", "Carolina", "Michelle", "Estefanía", "Dulce", "Yesenia"]
const kids = ["Santiago", "Mateo", "Sebastián", "Leonardo", "Matías", "Emiliano", "Diego", "Miguel Ángel", "Daniel", "Alexander", "Iker", "Gael", "Thiago", "Dylan", "Ángel", "Maximiliano", "Tadeo", "Bruno", "Lucas", "Emilio", "Joaquín", "Rodrigo", "Nicolás", "Samuel", "Damián", "Julián", "Valentino", "Axel", "Liam", "Aarón"]
const surnames = ["García", "Hernández", "Martínez", "López", "González", "Pérez", "Rodríguez", "Sánchez", "Cruz", "Flores", "Gómez", "Morales", "Vázquez", "Reyes", "Jiménez", "Torres", "Díaz", "Ruiz", "Mendoza", "Aguilar", "Garza", "Treviño", "Villarreal", "Cantú", "Salinas", "Leal", "Elizondo", "Guerra", "Cavazos", "Rangel", "Tamez", "Zambrano", "Montemayor", "Benavides", "Saldaña", "Ochoa", "Castillo", "Ramos", "Navarro", "Medina"]
const fullName = (first: readonly string[]) => `${pick(first)} ${pick(surnames)} ${pick(surnames)}`

const nouns = ["Tigres", "Leones", "Halcones", "Águilas", "Toros", "Lobos", "Pumas", "Jaguares", "Coyotes", "Venados", "Rayos", "Cometas", "Titanes", "Guerreros", "Vikingos", "Piratas", "Gladiadores", "Centauros", "Dragones", "Panteras", "Linces", "Bisontes", "Cuervos", "Tiburones", "Osos", "Zorros", "Búhos", "Escorpiones", "Mustangs", "Fénix"]
const places = ["FC", "del Norte", "Kaibil", "Real", "United", "del Sur", "Industrial", "Cumbres", "Mitras", "Contry", "Linda Vista", "Anáhuac", "Apodaca", "Escobedo", "Guadalupe", "San Nicolás"]
const palette: [string, string][] = [
  ["#ea580c", "#111827"], ["#1d4ed8", "#facc15"], ["#6d28d9", "#ffffff"], ["#047857", "#ffffff"], ["#1f2937", "#dc2626"], ["#dc2626", "#ffffff"],
  ["#0e7490", "#fde047"], ["#ca8a04", "#1e293b"], ["#be185d", "#fdf2f8"], ["#7c2d12", "#fbbf24"], ["#1e3a8a", "#c8a04a"], ["#15803d", "#fde047"],
  ["#a16207", "#0f172a"], ["#9a3412", "#fef3c7"], ["#475569", "#f8fafc"], ["#0284c7", "#ffffff"],
]
const teamNames = shuffle(nouns.flatMap((n) => places.map((p) => ({ name: `${n} ${p}`, short: (n.normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3) + p.replace(/^del? /, "")[0]).toUpperCase() }))))

// ---------------------------------------------------------------- ligas

type Block = { firstTime: string; slots: number }
type LeagueDef = {
  name: string
  category: "varonil" | "femenil" | "infantil"
  weekday: number
  blocks: Block[]
  /** Cupo (máximo de equipos) */
  cap: number
  teams: number
  ages?: [number, number]
}

const night = (weekday: number, day: string, category: "varonil" | "femenil", suffix = ""): LeagueDef[] => [
  { name: `Liga ${day} 2da fuerza${suffix}`, category, weekday, blocks: [{ firstTime: "19:00", slots: 2 }], cap: 16, teams: 16 },
  { name: `Liga ${day} 1ra fuerza${suffix}`, category, weekday, blocks: [{ firstTime: "21:40", slots: 2 }], cap: 16, teams: 16 },
]
const SAT_EVENING: Block[] = [{ firstTime: "18:00", slots: 6 }]

/** En el orden de generación: dentro de un mismo bloque compartido, la primera liga toma los primeros horarios. */
const LEAGUES: LeagueDef[] = [
  ...night(1, "lunes", "varonil"),
  ...night(2, "martes", "femenil", " femenil"),
  { name: "Liga miércoles Sub 13", category: "infantil", weekday: 3, blocks: [{ firstTime: "19:00", slots: 2 }], cap: 16, teams: 16, ages: [11, 12] },
  { name: "Liga miércoles Sub 15", category: "infantil", weekday: 3, blocks: [{ firstTime: "21:40", slots: 2 }], cap: 16, teams: 16, ages: [13, 14] },
  ...night(4, "jueves", "varonil"),
  ...night(5, "viernes", "varonil"),
  { name: "Liga sábado infantil Sub 9", category: "infantil", weekday: 6, blocks: [{ firstTime: "08:00", slots: 2 }], cap: 16, teams: 16, ages: [7, 8] },
  { name: "Liga sábado infantil Sub 11", category: "infantil", weekday: 6, blocks: [{ firstTime: "09:40", slots: 2 }], cap: 16, teams: 16, ages: [9, 10] },
  { name: "Liga sábado femenil", category: "femenil", weekday: 6, blocks: [{ firstTime: "11:40", slots: 2 }], cap: 16, teams: 16 },
  { name: "Liga sábado 4ta fuerza", category: "varonil", weekday: 6, blocks: SAT_EVENING, cap: 16, teams: 10 },
  { name: "Liga sábado 3ra fuerza", category: "varonil", weekday: 6, blocks: SAT_EVENING, cap: 16, teams: 12 },
  { name: "Liga sábado 2da fuerza", category: "varonil", weekday: 6, blocks: SAT_EVENING, cap: 16, teams: 13 },
  { name: "Liga sábado 1ra fuerza", category: "varonil", weekday: 6, blocks: SAT_EVENING, cap: 16, teams: 15 },
  { name: "Liga domingo 1ra fuerza", category: "varonil", weekday: 0, blocks: [{ firstTime: "08:00", slots: 2 }], cap: 16, teams: 16 },
  { name: "Liga domingo 2da fuerza", category: "varonil", weekday: 0, blocks: [{ firstTime: "09:40", slots: 2 }, { firstTime: "11:40", slots: 1 }], cap: 24, teams: 24 },
  { name: "Liga domingo 3ra fuerza", category: "varonil", weekday: 0, blocks: [{ firstTime: "12:30", slots: 3 }], cap: 24, teams: 19 },
]

/**
 * Avance de cada liga: semanas que lleva la temporada al día en que se corre el seed (lunes de esta semana − N).
 * De ahí sale todo: lo que ya pasó se juega y se firma, la liguilla se genera y se programa, lo que sigue queda pendiente.
 * Con 16 equipos: 15 jornadas + liguilla de 8 (cuartos, semis, final) = 18 semanas.
 */
const WEEKS_AGO: Record<string, number> = {
  // Terminadas (campeón y temporada cerrada)
  "Liga lunes 2da fuerza": 22,
  "Liga martes 1ra fuerza femenil": 25,
  "Liga sábado infantil Sub 9": 20,
  "Liga sábado 4ta fuerza": 14,
  // En liguilla
  "Liga lunes 1ra fuerza": 16, // semis jugadas este lunes, final el próximo
  "Liga jueves 2da fuerza": 15, // cuartos este jueves
  "Liga viernes 1ra fuerza": 16, // cuartos jugados, semis este viernes
  "Liga sábado femenil": 16, // semis este sábado
  "Liga domingo 1ra fuerza": 17, // final y tercer lugar este domingo
  // A media temporada
  "Liga martes 2da fuerza femenil": 7,
  "Liga miércoles Sub 15": 12,
  "Liga jueves 1ra fuerza": 6,
  "Liga sábado infantil Sub 11": 10,
  "Liga sábado 3ra fuerza": 9,
  "Liga sábado 1ra fuerza": 7,
  "Liga domingo 2da fuerza": 14,
  // Arrancando
  "Liga miércoles Sub 13": 2,
  "Liga viernes 2da fuerza": 1,
  "Liga sábado 2da fuerza": 2,
  "Liga domingo 3ra fuerza": 3,
}

const REFEREES = [
  { name: "Carlos Ruiz Garza", email: "carlos.ruiz@lastkt.mx", rest: 1 },
  { name: "Miguel Ángel Salinas", email: "miguel.salinas@lastkt.mx", rest: 2 },
  { name: "Roberto Cantú Leal", email: "roberto.cantu@lastkt.mx", rest: 3 },
  { name: "Javier Villarreal Tamez", email: "javier.villarreal@lastkt.mx", rest: 4 },
  { name: "Óscar Elizondo Rangel", email: "oscar.elizondo@lastkt.mx", rest: 5 },
  { name: "Héctor Benavides Ochoa", email: "hector.benavides@lastkt.mx", rest: 6 },
]
const DAY = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const POSITIONS = ["POR", "DEF", "DEF", "DEF", "MED", "MED", "MED", "DEL", "DEL", "DEL"] as const
const PLAYERS_PER_TEAM = 10

// ---------------------------------------------------------------- personas

const admin = new Client()
let phoneSeq = 8120000000

/** Invita y registra a alguien que no es jugador. Devuelve su id de usuario. */
async function account(role: "admin" | "arbitro" | "dt", name: string, fixedEmail?: string, teamId?: string) {
  // Teléfono y correo se reservan antes de esperar: varias altas corren a la vez
  const phone = String(phoneSeq++)
  const email = fixedEmail ?? `${slug(name)}.${phone.slice(-5)}@correo.mx`
  const inv = await admin.post("/invites", { name, contact: email, role, ...(teamId ? { teamId } : {}) })
  const c = new Client()
  await c.post(`/invites/${inv.code}/accept`, { name, email, phone, password: PASSWORD, acceptPrivacy: true })
  return (await c.get("/auth/me")).id as string
}

/** Invita, sube foto y registra a un jugador. Queda pendiente de validar. */
async function player(teamId: string, name: string, number: number, position: string, color: string, age: number, ref: Date, email?: string) {
  const phone = String(phoneSeq++)
  const inv = await admin.post("/invites", { name, contact: phone, role: "jugador", teamId, number, position })
  const c = new Client()
  const up = await c.req("POST", `/invites/${inv.code}/photo`, undefined, { data: await photo(color), type: "image/jpeg" })
  await c.post(`/invites/${inv.code}/accept`, { name, email: email ?? `${slug(name)}.${phone.slice(-5)}@correo.mx`, phone, password: PASSWORD, birthDate: birthFor(age, ref), photoId: up.id, acceptPrivacy: true })
  return (await c.get("/auth/me")).playerId as string
}

async function validateAll() {
  for (;;) {
    const pending = (await admin.get<any[]>("/rosters/pending")).filter((p) => p.hasAccount && p.photoFileId)
    if (!pending.length) return
    await pool(pending, CONCURRENCY, async (p) => {
      await admin.post(`/rosters/${p.rosterId}/validate`)
    })
  }
}

// ---------------------------------------------------------------- partidos simulados

/** Muestra de Poisson (Knuth): goles y tarjetas por partido. */
function poisson(lambda: number) {
  const l = Math.exp(-lambda)
  let k = 0
  let p = 1
  do {
    k++
    p *= rand()
  } while (p > l)
  return k - 1
}

/** Elige con peso: delanteros anotan más, defensas reciben más tarjetas. */
function weighted<T>(items: T[], weight: (x: T) => number) {
  const total = items.reduce((n, x) => n + weight(x), 0)
  let r = rand() * total
  for (const x of items) if ((r -= weight(x)) <= 0) return x
  return items.at(-1)!
}

/** Goles esperados por equipo en 7v7 (dos tiempos de 25 minutos). */
const BASE_GOALS = { varonil: 2.4, femenil: 2.1, infantil: 2.7 } as const
const SCORE_WEIGHT: Record<string, number> = { POR: 0.05, DEF: 0.8, MED: 2.2, DEL: 4.5 }
const ASSIST_WEIGHT: Record<string, number> = { POR: 0.2, DEF: 1, MED: 3, DEL: 2 }
const CARD_WEIGHT: Record<string, number> = { POR: 0.3, DEF: 3, MED: 2, DEL: 1.2 }

type Sim = {
  teams: Team[]
  rosters: Map<Team, string[]>
  seasons: Map<LeagueDef, string>
  refs: { id: string; rest: number }[]
  fields: { id: string; name: string }[]
  excludedDates: string[]
}

const NOTES = ["Partido sin incidentes.", "Se jugó con lluvia ligera.", "Inició 10 minutos tarde por el partido anterior.", "Un jugador atendido por golpe en la rodilla, terminó el partido.", "Afición con buen comportamiento.", "Balón cambiado al medio tiempo."]

async function progress(sim: Sim) {
  const todayIso = iso(today)
  const position = new Map<string, string>()
  const strength = new Map<string, number>()
  /** Cada equipo tiene un goleador estrella (pesa el doble) */
  const stars = new Set<string>()
  for (const t of sim.teams) {
    const ids = sim.rosters.get(t)!
    ids.forEach((id, i) => position.set(id, POSITIONS[i]!))
    stars.add(ids[7 + Math.floor(rand() * 3)]!)
    // Fuerza ~ normal(0, 0.3): unos equipos dominan, otros sufren
    strength.set(t.seasonTeamId, (rand() + rand() + rand() + rand() - 2) * 0.55)
  }
  const pos = (id: string) => position.get(id) ?? "MED"
  const fieldId = new Map(sim.fields.map((f) => [f.name, f.id]))

  /** Fecha de cada partido jugado: los cargos de arbitraje y multas se pagan según su antigüedad */
  const playedOn = new Map<string, string>()
  async function play(m: any, l: LeagueDef, playoff: boolean) {
    playedOn.set(m.id, m.date ?? String(m.startsAt ?? todayIso).slice(0, 10))
    const d = await admin.get(`/matches/${m.id}`)
    const cfg = { assists: l.category !== "infantil", mvp: l.name.includes("1ra fuerza") }
    // No presentación: rara, solo en fase regular
    if (!playoff && rand() < 0.012) {
      const absent = rand() < 0.5 ? m.homeId : m.awayId
      await admin.post(`/matches/${m.id}/forfeit`, { absentSeasonTeamId: absent, reason: "No se presentó dentro de los 15 minutos de tolerancia" })
      return
    }
    const present: Record<"home" | "away", string[]> = { home: [], away: [] }
    for (const side of ["home", "away"] as const) {
      const ok = shuffle((d.eligible[side] as any[]).filter((p) => p.eligible).map((p) => p.playerId as string))
      present[side] = ok.slice(0, Math.max(Math.min(ok.length, 5), Math.min(ok.length, 7 + Math.floor(rand() * 4))))
      await admin.post(`/matches/${m.id}/checkin`, { seasonTeamId: side === "home" ? m.homeId : m.awayId, playerIds: present[side] })
    }
    const team = { home: m.homeId as string, away: m.awayId as string }
    const other = (side: "home" | "away") => (side === "home" ? "away" : "home")
    const base = BASE_GOALS[l.category]
    const lambda = {
      home: base * Math.exp(strength.get(team.home)! - 0.8 * strength.get(team.away)! + 0.05),
      away: base * Math.exp(strength.get(team.away)! - 0.8 * strength.get(team.home)!),
    }
    type Ev = { type: string; side: "home" | "away"; playerId: string; relatedPlayerId?: string; minute: number }
    const events: Ev[] = []
    const minute = () => 1 + Math.floor(rand() * 50)
    const goals = { home: 0, away: 0 }
    for (const side of ["home", "away"] as const) {
      goals[side] = poisson(lambda[side])
      for (let i = 0; i < goals[side]; i++) {
        const r = rand()
        if (r < 0.02 && present[other(side)].length) {
          // Autogol: lo anota un rival y suma para este lado
          events.push({ type: "autogol", side: other(side), playerId: weighted(present[other(side)], (p) => (pos(p) === "DEF" ? 3 : 1)), minute: minute() })
          continue
        }
        const scorer = weighted(present[side], (p) => SCORE_WEIGHT[pos(p)]! * (stars.has(p) ? 2.2 : 1))
        if (r < 0.08) {
          events.push({ type: "penal", side, playerId: scorer, minute: minute() })
          continue
        }
        const mates = present[side].filter((p) => p !== scorer)
        const assist = cfg.assists && mates.length && rand() < 0.62 ? weighted(mates, (p) => ASSIST_WEIGHT[pos(p)]!) : undefined
        events.push({ type: "gol", side, playerId: scorer, ...(assist ? { relatedPlayerId: assist } : {}), minute: minute() })
      }
      // Tarjetas: amarillas frecuentes, rojas raras; los niños casi no
      const yellows = poisson(l.category === "infantil" ? 0.25 : l.category === "femenil" ? 0.55 : 0.85)
      const carded: string[] = []
      for (let i = 0; i < yellows; i++) {
        const p = weighted(present[side], (x) => CARD_WEIGHT[pos(x)]! * (carded.includes(x) ? 0.08 : 1))
        carded.push(p)
        events.push({ type: "amarilla", side, playerId: p, minute: minute() })
      }
      if (rand() < (l.category === "infantil" ? 0.003 : 0.025)) events.push({ type: "roja", side, playerId: weighted(present[side], (x) => CARD_WEIGHT[pos(x)]!), minute: minute() })
    }
    events.sort((a, b) => a.minute - b.minute)
    const draw = goals.home === goals.away
    const pens = playoff && draw ? (rand() < 0.5 ? { homePens: 5, awayPens: 3 + Math.floor(rand() * 2) } : { homePens: 3 + Math.floor(rand() * 2), awayPens: 5 }) : {}
    const mvp = cfg.mvp ? (() => {
      const winner = goals.home === goals.away ? (rand() < 0.5 ? "home" : "away") : goals.home > goals.away ? "home" : "away"
      const scorers = events.filter((e) => e.side === winner && (e.type === "gol" || e.type === "penal")).map((e) => e.playerId)
      return { side: winner as "home" | "away", playerId: scorers.length ? pick(scorers) : pick(present[winner]) }
    })() : null
    const body = (e: Ev, withMinute: boolean) => ({ type: e.type, seasonTeamId: team[e.side], playerId: e.playerId, ...(e.relatedPlayerId ? { relatedPlayerId: e.relatedPlayerId } : {}), ...(withMinute ? { minute: e.minute } : {}), syncId: crypto.randomUUID() })

    if (rand() < 0.8) {
      // Registro en vivo, minuto a minuto
      await admin.post(`/matches/${m.id}/start`, { period: "1T" })
      for (const e of events.filter((x) => x.minute <= 25)) await admin.post(`/matches/${m.id}/events`, body(e, true))
      await admin.post(`/matches/${m.id}/halftime`)
      await admin.post(`/matches/${m.id}/start`, { period: "2T" })
      for (const e of events.filter((x) => x.minute > 25)) await admin.post(`/matches/${m.id}/events`, body(e, true))
      if (mvp) await admin.post(`/matches/${m.id}/events`, { type: "mvp", seasonTeamId: team[mvp.side], playerId: mvp.playerId, minute: 50, syncId: crypto.randomUUID() })
      await admin.post(`/matches/${m.id}/finish`)
      if (pens.homePens !== undefined) await admin.post(`/matches/${m.id}/penalties`, pens)
    } else {
      // Captura rápida al final: sin minutos
      const all = [...events.map((e) => body(e, false)), ...(mvp ? [{ type: "mvp", seasonTeamId: team[mvp.side], playerId: mvp.playerId, syncId: crypto.randomUUID() }] : [])]
      await admin.post(`/matches/${m.id}/quick-result`, { events: all, ...pens })
    }
    await admin.post(`/matches/${m.id}/sign`, rand() < 0.25 ? { notes: pick(NOTES) } : {})
  }

  /** Programa los partidos de liguilla sin fecha en el horario de la liga, con un árbitro que no descanse ese día. */
  async function schedule(l: LeagueDef, seasonId: string, date: string) {
    const bracket = await admin.get(`/seasons/${seasonId}/playoffs`)
    const games = bracket.phases.flatMap((p: any) => p.series.flatMap((x: any) => x.games)).filter((g: any) => !g.startsAt)
    if (!games.length) return
    const taken = new Set((await admin.get<any[]>(`/matches?date=${date}`)).map((x) => `${x.time}|${x.field}`))
    const cells = l.blocks.flatMap((b) => Array.from({ length: b.slots }, (_, i) => { const [h, mi] = b.firstTime.split(":").map(Number); const t = h! * 60 + mi! + i * 50; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}` })).flatMap((time) => sim.fields.map((f) => ({ time, field: f.name }))).filter((c) => !taken.has(`${c.time}|${c.field}`))
    const weekday = new Date(`${date}T12:00:00`).getDay()
    for (const g of games) {
      const cell = cells.shift()
      if (!cell) throw new Error(`${l.name}: sin horario libre el ${date} para la liguilla`)
      let ok = false
      for (const r of shuffle(sim.refs.filter((x) => x.rest !== weekday))) {
        try {
          await admin.req("PATCH", `/matches/${g.id}/schedule`, { date, time: cell.time, fieldId: fieldId.get(cell.field), refereeId: r.id, reason: "Programación de la liguilla" })
          ok = true
          break
        } catch (e) {
          // Ese árbitro ya tiene partido a esa hora: probar con otro
          if (!String(e).includes("El árbitro tiene otro partido")) throw e
        }
      }
      if (!ok) throw new Error(`${l.name}: ningún árbitro libre el ${date} a las ${cell.time}`)
    }
  }

  const status = new Map<LeagueDef, string>()
  await pool([...sim.seasons], 5, async ([l, seasonId]) => {
    const rounds = await admin.get<any[]>(`/seasons/${seasonId}/rounds`)
    const regular = rounds.flatMap((r) => r.matches).sort((a: any, b: any) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    const past = regular.filter((m: any) => m.date < todayIso)
    for (const m of past) await play(m, l, false)
    const played = rounds.filter((r) => r.matches.length && r.matches.every((m: any) => m.date < todayIso)).length
    if (past.length < regular.length) {
      status.set(l, `jornada ${played} de ${rounds.length}`)
      return
    }
    // Fase regular completa: liguilla semana a semana, en el mismo día y horario de la liga
    await admin.post(`/seasons/${seasonId}/playoffs`)
    let date = regular.at(-1).date as string
    for (;;) {
      do date = iso(addDays(new Date(`${date}T12:00:00`), 7))
      while (sim.excludedDates.includes(date))
      await schedule(l, seasonId, date)
      const b = await admin.get(`/seasons/${seasonId}/playoffs`)
      const open = b.phases.flatMap((p: any) => p.series.flatMap((x: any) => x.games.map((g: any) => ({ g, phase: p.name })))).filter((x: any) => x.g.status === "programado" || x.g.status === "reprogramado")
      if (date >= todayIso) {
        status.set(l, `liguilla: ${[...new Set(open.map((x: any) => x.phase))].join(" y ")} el ${date}`)
        return
      }
      for (const x of open) await play(x.g, l, true)
      const res = await admin.post(`/seasons/${seasonId}/playoffs/advance`)
      if (res.done) {
        await admin.post(`/seasons/${seasonId}/close`)
        status.set(l, `terminada: campeón ${res.champion.name}`)
        return
      }
    }
  })

  // Lesionados en las ligas que siguen jugando (los marca el DT; no pueden jugar hasta que los den de alta)
  for (const t of sim.teams.filter((x) => !status.get(x.league)!.startsWith("terminada"))) {
    if (rand() > 0.18) continue
    const roster = await admin.get<any[]>(`/season-teams/${t.seasonTeamId}/roster`)
    const p = pick(roster.filter((r: any) => r.status === "activo"))
    if (p) await admin.patch(`/rosters/${p.rosterId ?? p.id}`, { status: "lesionado" })
  }

  // Pagos: las ligas terminadas liquidaron todo; las activas deben algo, más entre más reciente
  await pool(sim.teams, CONCURRENCY, async (t) => {
    const done = status.get(t.league)!.startsWith("terminada")
    const moroso = rand() < 0.12
    const account = await admin.get(`/season-teams/${t.seasonTeamId}/account`)
    for (const p of account.items as any[]) {
      if (p.status !== "pendiente" && p.status !== "vencido") continue
      // La deuda vieja casi siempre ya se pagó; lo pendiente se concentra en las últimas semanas y en los morosos
      const age = p.matchId && playedOn.has(p.matchId) ? (Date.parse(todayIso) - Date.parse(playedOn.get(p.matchId)!)) / 86_400_000 : 60
      const base = p.concept === "inscripcion" ? 0.95 : age > 21 ? 0.97 : age > 7 ? 0.8 : 0.45
      const odds = done ? 1 : moroso ? base * 0.45 : p.concept === "multa" ? base - 0.1 : base
      if (rand() < odds) await admin.post(`/payments/${p.id}/pay`, { method: rand() < 0.7 ? "efectivo" : rand() < 0.8 ? "transferencia" : "tarjeta" })
    }
  })
  return [...sim.seasons.keys()].map((l) => [l, status.get(l)!] as const)
}

// ---------------------------------------------------------------- fechas

/**
 * La API guarda cada captura, firma, cargo y aviso con la hora actual. Para que la demo se vea como una liga real
 * (historial de sanciones, "hace 3 semanas", pagos vencidos), aquí se mueven esas fechas a la del partido.
 * Es lo único que el seed escribe directo en la base, y solo toca fechas.
 */
async function realisticDates() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.log("   Sin DATABASE_URL: se omite (las fechas quedan con la hora de hoy)")
    return
  }
  const db = postgres(url, { max: 1, onnotice: () => {} })
  await db.begin(async (q) => {
    // Eventos al minuto en que ocurrieron; cédula firmada al terminar el partido
    await q`update match_events e set created_at = m.starts_at + make_interval(mins => coalesce(e.minute, 50)) from matches m where e.match_id = m.id and m.starts_at < now() - interval '3 hours'`
    await q`update matches set signed_at = starts_at + interval '75 minutes' where signed_at is not null and starts_at < now() - interval '3 hours'`
    await q`update sanctions s set created_at = m.starts_at + interval '80 minutes' from matches m where s.origin_match_id = m.id and m.starts_at < now() - interval '3 hours'`
    // Arbitrajes y multas: se cargan al firmar y vencen en 7 días; los pagados se cubrieron entre 0 y 6 días después
    await q`update payments p set created_at = m.starts_at + interval '80 minutes', due_date = (m.starts_at + interval '7 days')::date from matches m where p.match_id = m.id and m.starts_at < now() - interval '3 hours'`
    // Inscripciones: se cargan 10 días antes de la primera jornada y vencen el día que arranca
    await q`update payments p set created_at = (s.start_date - 10)::timestamptz + interval '19 hours', due_date = s.start_date from season_teams st join seasons s on s.id = st.season_id where p.season_team_id = st.id and p.concept = 'inscripcion'`
    await q`update payments set paid_at = least(created_at + make_interval(days => (abs(hashtext(id::text)) % 7)), now() - interval '1 hour') where paid_at is not null`
    // Avisos y bitácora de cada partido, a la hora de su cédula
    await q`update notifications n set created_at = m.starts_at + interval '80 minutes' from matches m where n.href = '/partidos/' || m.id and m.starts_at < now() - interval '3 hours'`
    await q`update notifications set read_at = created_at + interval '1 day' where read_at is not null and read_at < created_at`
    await q`update audit_log a set created_at = m.starts_at + interval '80 minutes' from matches m where a.entity = 'match' and a.entity_id = m.id::text and m.starts_at < now() - interval '3 hours'`
    // Altas en el plantel: antes de que arranque la temporada
    await q`update rosters r set joined_at = (s.start_date - 12)::timestamptz + interval '20 hours', validated_at = case when r.validated_at is not null then (s.start_date - 11)::timestamptz + interval '10 hours' end from seasons s where s.id = r.season_id and r.joined_at > (s.start_date)::timestamptz`
  })
  await db.end()
}

// ---------------------------------------------------------------- carga

type Team = { seasonTeamId: string; teamId: string; name: string; primary: string; league: LeagueDef }

async function main() {
  const inst = await new Client().get("/instance")
  if (inst.setupDone) throw new Error("La instancia ya está configurada. Usa una base vacía para cargar el seed.")
  const t0 = Date.now()
  // Cada liga arranca un lunes distinto según su avance (WEEKS_AGO)
  const monday = addDays(today, -((today.getDay() + 6) % 7))
  const startOf = (l: LeagueDef) => addDays(monday, -7 * (WEEKS_AGO[l.name] ?? 0))
  const excludedDates = [-1, 0, 1].flatMap((k) => [`${today.getFullYear() + k}-12-24`, `${today.getFullYear() + k}-12-25`, `${today.getFullYear() + k}-12-31`, `${today.getFullYear() + k + 1}-01-01`])
  const seasonName = (d: Date) => `${d.getMonth() < 4 ? "Primavera" : d.getMonth() < 8 ? "Verano" : "Otoño"} ${d.getFullYear()}`

  console.log("1/7 Instancia, administradores y sede")
  await admin.post("/instance/setup", {
    brand: { name: "Las TKT", short: "LT", color: "#d7182a", city: "Monterrey, N.L.", contactEmail: "contacto@lastkt.mx", contactPhone: "8180001450" },
    admin: { name: "Adrián Olvera", email: "adrian.olvera@lastkt.mx", phone: "8180001451", password: PASSWORD },
    venue: { name: "Complejo Las TKT", address: "Av. Las Torres 1450, Col. Industrial, Monterrey, N.L.", fields: 4, modality: "7v7" },
  })
  await admin.patch("/instance", { name: "Las TKT", short: "LT", color: "#d7182a", city: "Monterrey, N.L.", contactEmail: "contacto@lastkt.mx", contactPhone: "8180001450", package: "premium", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 180000, arbitraje: 25000, roja: 20000, amarilla: 0 } })
  const [tkt] = await admin.get<any[]>("/venues")
  await admin.patch(`/venues/${tkt.id}`, { hours: "Lunes a viernes 19:00 a 23:30; sábado 8:00 a 13:30 y 18:00 a 23:00; domingo 8:00 a 15:00", services: ["estacionamiento", "vestidores", "baños", "iluminacion", "cafeteria"], phone: "8180001450" })
  for (const f of tkt.fields) await admin.patch(`/fields/${f.id}`, { lights: true })
  const fields: string[] = tkt.fields.map((f: any) => f.id)
  await account("admin", "Mariana Treviño Garza", "mariana.trevino@lastkt.mx")

  console.log("2/7 Árbitros")
  const refs: { id: string; rest: number }[] = []
  for (const r of REFEREES) refs.push({ id: await account("arbitro", r.name, r.email), rest: r.rest })

  console.log(`3/7 ${LEAGUES.length} ligas y ${LEAGUES.reduce((n, l) => n + l.teams, 0)} equipos`)
  const seasons = new Map<LeagueDef, string>()
  const teams: Team[] = []
  let nameIdx = 0
  for (const l of LEAGUES) {
    const league = await admin.post("/leagues", { name: l.name, modality: "7v7", category: l.category, venueId: tkt.id, description: `${DAY[l.weekday]![0]!.toUpperCase()}${DAY[l.weekday]!.slice(1)}, ${l.blocks.map((b) => `${b.slots} horario${b.slots > 1 ? "s" : ""} desde las ${b.firstTime}`).join(" y ")}, 4 canchas.` })
    const season = await admin.post("/seasons", {
      leagueId: league.id,
      name: seasonName(startOf(l)),
      config: {
        slots: l.cap,
        playoffs: { qualified: l.teams >= 24 ? 16 : l.teams >= 12 ? 8 : 4, drawTiebreak: "penales", thirdPlace: l.name.includes("1ra fuerza"), minAttendance: l.category === "infantil" ? 0 : 3 },
        roster: { minPlayers: 7, maxPlayers: 20, ...(l.ages ? { minAge: l.ages[0], maxAge: l.ages[1] } : {}) },
        stats: { assists: l.category !== "infantil", mvp: l.name.includes("1ra fuerza") },
      },
      schedule: { startDate: iso(startOf(l)), days: l.blocks.map((b) => ({ weekday: l.weekday, firstTime: b.firstTime, slotMinutes: 50, slots: b.slots, fields })), excludedDates },
    })
    seasons.set(l, season.id)
    for (let i = 0; i < l.teams; i++) {
      const name = teamNames[nameIdx++ % teamNames.length]!
      const [primary, secondary] = palette[nameIdx % palette.length]!
      const st = await admin.post(`/seasons/${season.id}/teams`, { team: { name: name.name, short: name.short, primaryColor: primary, secondaryColor: secondary } })
      teams.push({ seasonTeamId: st.id, teamId: st.teamId, name: name.name, primary, league: l })
    }
  }

  console.log("4/7 Directores técnicos")
  // La mayoría con un equipo; algunos con dos de la misma liga y otros con equipos en ligas distintas
  const dts: { id: string; teams: Team[] }[] = []
  const jorge = { id: "", teams: [] as Team[] }
  const byLeague = (name: string) => teams.filter((t) => t.league.name === name)
  // Jorge Medina: 2 equipos en la liga del lunes (1ra fuerza) y 1 en la del domingo (2da fuerza)
  for (const t of [...byLeague("Liga lunes 1ra fuerza").slice(0, 2), byLeague("Liga domingo 2da fuerza")[0]!]) jorge.teams.push(t)
  const assigned = new Set(jorge.teams)
  for (const t of teams) {
    if (assigned.has(t)) continue
    assigned.add(t)
    const dt = { id: "", teams: [t] }
    const r = rand()
    const sameLeague = teams.find((o) => !assigned.has(o) && o.league === t.league)
    const otherLeague = teams.find((o) => !assigned.has(o) && o.league !== t.league && o.league.category === t.league.category && o.league.weekday !== t.league.weekday)
    if (r < 0.1 && sameLeague) dt.teams.push(sameLeague)
    else if (r < 0.22 && otherLeague) dt.teams.push(otherLeague)
    for (const o of dt.teams) assigned.add(o)
    dts.push(dt)
  }
  jorge.id = await account("dt", "Jorge Medina Cavazos", "jorge.medina@lastkt.mx", jorge.teams[0]!.teamId)
  for (const t of jorge.teams.slice(1)) await admin.put(`/teams/${t.teamId}/staff`, { userId: jorge.id, role: "dt" })
  await pool(dts, CONCURRENCY, async (dt) => {
    const name = fullName(dt.teams[0]!.league.category === "femenil" ? women : men)
    dt.id = await account("dt", name, undefined, dt.teams[0]!.teamId)
    for (const t of dt.teams.slice(1)) await admin.put(`/teams/${t.teamId}/staff`, { userId: dt.id, role: "dt" })
  })

  const totalPlayers = teams.length * PLAYERS_PER_TEAM
  console.log(`5/7 ${totalPlayers} jugadores con foto (tarda varios minutos)`)
  // Jugadores con cuenta fija para probar: uno varonil en 2 ligas, una femenil en 2 ligas
  const showcase = new Map<Team, { index: number; name: string; email: string }>([
    [byLeague("Liga lunes 1ra fuerza")[0]!, { index: 7, name: "Luis Ángel Ramírez", email: "luis.angel@lastkt.mx" }],
    [byLeague("Liga martes 1ra fuerza femenil")[0]!, { index: 4, name: "Ana Lucía Garza", email: "ana.lucia@lastkt.mx" }],
  ])
  const rosters = new Map<Team, string[]>()
  let done = 0
  await pool(teams, CONCURRENCY, async (t) => {
    const ids: string[] = []
    const [minAge, maxAge] = t.league.ages ?? [18, 38]
    const first = t.league.category === "femenil" ? women : t.league.category === "infantil" ? kids : men
    for (let i = 0; i < PLAYERS_PER_TEAM; i++) {
      const fixed = showcase.get(t)?.index === i ? showcase.get(t)! : undefined
      const age = minAge + Math.floor(rand() * (maxAge - minAge + 1))
      ids.push(await player(t.teamId, fixed?.name ?? fullName(first), i === 0 ? 1 : i + 1, POSITIONS[i]!, t.primary, fixed ? 27 : age, startOf(t.league), fixed?.email))
    }
    rosters.set(t, ids)
    if (++done % 25 === 0) console.log(`   ${done}/${teams.length} equipos (${Math.round((Date.now() - t0) / 1000)} s)`)
  })
  await validateAll()

  console.log("6/7 Jugadores en equipos de ligas distintas")
  // Entre semana y fin de semana (misma categoría): ~40 varoniles y ~8 femeniles juegan en 2 ligas
  const weekend = (t: Team) => t.league.weekday === 6 || t.league.weekday === 0
  const crossings: { from: Team; to: Team; index: number }[] = [
    { from: byLeague("Liga lunes 1ra fuerza")[0]!, to: byLeague("Liga sábado 1ra fuerza")[0]!, index: 7 },
    { from: byLeague("Liga martes 1ra fuerza femenil")[0]!, to: byLeague("Liga sábado femenil")[0]!, index: 4 },
  ]
  const weekdayMen = teams.filter((t) => t.league.category === "varonil" && !weekend(t))
  const weekendMen = teams.filter((t) => t.league.category === "varonil" && weekend(t))
  for (let k = 0; k < 40; k++) crossings.push({ from: weekdayMen[(k * 7) % weekdayMen.length]!, to: weekendMen[(k * 5 + 1) % weekendMen.length]!, index: 1 + (k % 9) })
  const weekdayWomen = teams.filter((t) => t.league.category === "femenil" && !weekend(t))
  const weekendWomen = teams.filter((t) => t.league.category === "femenil" && weekend(t))
  for (let k = 0; k < 8; k++) crossings.push({ from: weekdayWomen[(k * 3 + 1) % weekdayWomen.length]!, to: weekendWomen[(k * 2 + 1) % weekendWomen.length]!, index: 2 + (k % 8) })
  const used = new Set<string>()
  const extraNumber = new Map<Team, number>()
  for (const c of crossings) {
    const playerId = rosters.get(c.from)![c.index]!
    if (used.has(playerId)) continue
    used.add(playerId)
    const number = (extraNumber.get(c.to) ?? 20) + 1
    extraNumber.set(c.to, number)
    await admin.post(`/season-teams/${c.to.seasonTeamId}/roster`, { playerId, number, position: POSITIONS[c.index] })
  }
  await validateAll()

  console.log("7/7 Calendarios con árbitros (cada uno descansa un día) y publicación")
  // Los árbitros se reparten al generar el calendario entre los activos: el que descansa ese día se desactiva mientras tanto
  for (const weekday of [1, 2, 3, 4, 5, 6, 0]) {
    for (const r of refs) await admin.patch(`/users/${r.id}`, { active: r.rest !== weekday })
    for (const l of LEAGUES.filter((x) => x.weekday === weekday)) {
      const id = seasons.get(l)!
      const res = await admin.post(`/seasons/${id}/calendar`)
      if (res.skippedWeeks.length) console.log(`   ${l.name}: ${res.skippedWeeks.length} semanas sin lugar (festivos)`)
      await admin.post(`/seasons/${id}/publish`)
      console.log(`   ${l.name}: ${res.rounds} jornadas, ${res.matches} partidos`)
    }
  }
  for (const r of refs) await admin.patch(`/users/${r.id}`, { active: true })

  console.log("8/8 Temporadas en curso: partidos, liguillas, campeones, lesionados y pagos (tarda unos minutos)")
  const status = await progress({ teams, rosters, seasons, refs, fields: tkt.fields, excludedDates })
  for (const [l, st] of status) console.log(`   ${l.name.padEnd(32)}${st}`)

  console.log("9/9 Fechas realistas (la API registra todo con la hora de hoy)")
  await realisticDates()

  console.log(`\nSeed de Las TKT listo en ${Math.round((Date.now() - t0) / 1000)} s.`)
  console.log("Cuentas (contraseña demo1234):")
  console.log("  adrian.olvera@lastkt.mx     administrador")
  console.log("  mariana.trevino@lastkt.mx   administradora")
  for (const r of REFEREES) console.log(`  ${r.email.padEnd(28)}árbitro, descansa el ${DAY[r.rest]}`)
  console.log(`  jorge.medina@lastkt.mx      DT de ${jorge.teams.map((t) => `${t.name} (${t.league.name})`).join(", ")}`)
  console.log(`  luis.angel@lastkt.mx        jugador en ${crossings[0]!.from.name} (${crossings[0]!.from.league.name}) y ${crossings[0]!.to.name} (${crossings[0]!.to.league.name})`)
  console.log(`  ana.lucia@lastkt.mx         jugadora en ${crossings[1]!.from.name} (${crossings[1]!.from.league.name}) y ${crossings[1]!.to.name} (${crossings[1]!.to.league.name})`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
