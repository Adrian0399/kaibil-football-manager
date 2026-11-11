/**
 * Datos de demostración para una instancia vacía, cargados a través de la propia API (como lo haría un administrador).
 * Uso: con la API corriendo y una base vacía →  pnpm --filter @kaibil/api demo:seed
 *
 * Cuentas (contraseña demo1234): adrian.olvera@lastkt.mx (admin), carlos.ruiz@lastkt.mx (árbitro),
 * jorge.medina@lastkt.mx (DT de Tigres FC), luis.angel@lastkt.mx (jugador en Tigres FC y Pumas Kaibil).
 */
import { randomUUID } from "node:crypto"
import sharp from "sharp"

const API = process.env.API_URL ?? "http://localhost:4000"
const ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000"
const PASSWORD = "demo1234"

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
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
let seed = 20261110
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!
let phoneSeq = 8120000000

async function photo(color: [number, number, number]) {
  return sharp({ create: { width: 480, height: 480, channels: 3, background: { r: color[0], g: color[1], b: color[2] } } })
    .composite([{ input: Buffer.from(`<svg width="480" height="480"><circle cx="240" cy="190" r="95" fill="#ffffff" fill-opacity="0.85"/><rect x="95" y="300" width="290" height="180" rx="140" fill="#ffffff" fill-opacity="0.85"/></svg>`) }])
    .jpeg()
    .toBuffer()
}

const firstNames = ["Diego", "Mateo", "Santiago", "Emiliano", "Leonardo", "Iker", "Sebastián", "Gael", "Rodrigo", "Andrés", "Fernando", "Omar", "Alan", "Brayan", "Ulises", "Isaac", "Joel", "Rafael", "Hugo", "Saúl"]
const lastNames = ["García", "Hernández", "Martínez", "López", "González", "Pérez", "Rodríguez", "Sánchez", "Cruz", "Flores", "Gómez", "Morales", "Vázquez", "Reyes", "Jiménez", "Torres", "Díaz", "Ruiz", "Mendoza", "Aguilar"]
const positions = ["POR", "DEF", "DEF", "DEF", "MED", "MED", "MED", "DEL", "DEL"] as const

type TeamSeed = { name: string; short: string; primary: string; secondary: string }
const leagueA: TeamSeed[] = [
  { name: "Tigres FC", short: "TIG", primary: "#ea580c", secondary: "#111827" },
  { name: "Leones", short: "LEO", primary: "#1d4ed8", secondary: "#facc15" },
  { name: "Real Barrio", short: "RBA", primary: "#6d28d9", secondary: "#ffffff" },
  { name: "Deportivo Sur", short: "DSU", primary: "#047857", secondary: "#ffffff" },
  { name: "Halcones", short: "HAL", primary: "#1f2937", secondary: "#dc2626" },
  { name: "Atlético Norte", short: "ATN", primary: "#dc2626", secondary: "#ffffff" },
  { name: "Galácticos", short: "GAL", primary: "#0e7490", secondary: "#fde047" },
  { name: "Rayos", short: "RAY", primary: "#ca8a04", secondary: "#1e293b" },
  { name: "Cometas", short: "COM", primary: "#be185d", secondary: "#fdf2f8" },
  { name: "Toros", short: "TOR", primary: "#7c2d12", secondary: "#fbbf24" },
]
const leagueB: TeamSeed[] = [
  { name: "Pumas Kaibil", short: "PUK", primary: "#1e3a8a", secondary: "#c8a04a" },
  { name: "Jaguares", short: "JAG", primary: "#15803d", secondary: "#fde047" },
  { name: "Águilas Doradas", short: "AGD", primary: "#a16207", secondary: "#0f172a" },
  { name: "Venados", short: "VEN", primary: "#9a3412", secondary: "#fef3c7" },
  { name: "Lobos Grises", short: "LOB", primary: "#475569", secondary: "#f8fafc" },
  { name: "Delfines", short: "DEL", primary: "#0284c7", secondary: "#ffffff" },
]

const admin = new Client()

/** Invita y registra a alguien con un rol de staff. */
async function staff(role: "arbitro" | "dt", name: string, email: string, teamId?: string) {
  const inv = await admin.post("/invites", { name, contact: email, role, ...(teamId ? { teamId } : {}) })
  const c = new Client()
  await c.post(`/invites/${inv.code}/accept`, { name, email, phone: String(phoneSeq++), password: PASSWORD, acceptPrivacy: true })
  return c
}

/** Invita, sube foto, registra y valida a un jugador. */
async function player(teamId: string, name: string, number: number, position: string, color: string, opts: { email?: string; validate?: boolean } = {}) {
  const phone = String(phoneSeq++)
  const inv = await admin.post("/invites", { name, contact: phone, role: "jugador", teamId, number, position })
  const c = new Client()
  const hex = parseInt(color.slice(1), 16)
  const up = await c.req("POST", `/invites/${inv.code}/photo`, undefined, { data: await photo([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]), type: "image/jpeg" })
  const year = 1985 + Math.floor(rand() * 20)
  await c.post(`/invites/${inv.code}/accept`, { name, email: opts.email ?? `${name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, ".")}.${phone.slice(-4)}@correo.mx`, phone, password: PASSWORD, birthDate: `${year}-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}`, photoId: up.id, acceptPrivacy: true })
  const me = await c.get("/auth/me")
  return { playerId: me.playerId as string, client: c }
}

async function validateAll() {
  for (const p of await admin.get<any[]>("/rosters/pending")) if (p.hasAccount && p.photoFileId) await admin.post(`/rosters/${p.rosterId}/validate`)
}

/** Juega un partido con captura rápida usando solo jugadores elegibles (suspendidos no). */
async function playMatch(m: any, _roster: Map<string, string[]>, opts: { cards?: boolean } = {}) {
  const goals = () => {
    const r = rand()
    return r < 0.22 ? 0 : r < 0.5 ? 1 : r < 0.75 ? 2 : r < 0.9 ? 3 : 4
  }
  const detail = await admin.get(`/matches/${m.id}`)
  const events: any[] = []
  for (const [team, side] of [[m.homeId, "home"], [m.awayId, "away"]] as const) {
    const ok = (detail.eligible[side] as any[]).filter((p) => p.eligible).map((p) => p.playerId)
    for (let i = 0, n = goals(); i < n; i++) events.push({ type: "gol", seasonTeamId: team, playerId: pick(ok.slice(Math.min(4, ok.length - 1))), syncId: randomUUID() })
    if (opts.cards && rand() < 0.4) events.push({ type: "amarilla", seasonTeamId: team, playerId: pick(ok.slice(1)), syncId: randomUUID() })
    if (opts.cards && rand() < 0.04) events.push({ type: "roja", seasonTeamId: team, playerId: pick(ok.slice(1)), syncId: randomUUID() })
  }
  await admin.post(`/matches/${m.id}/quick-result`, { events })
  await admin.post(`/matches/${m.id}/sign`, {})
}

async function main() {
  const inst = await new Client().get("/instance")
  if (inst.setupDone) throw new Error("La instancia ya está configurada. Usa una base vacía para cargar la demo.")
  const today = new Date()

  console.log("1/7 Instancia, administrador y sedes")
  await admin.post("/instance/setup", {
    brand: { name: "Las TKT", short: "LT", color: "#d7182a", city: "Monterrey, N.L.", contactEmail: "contacto@lastkt.mx", contactPhone: "8180001450" },
    admin: { name: "Adrián Olvera", email: "adrian.olvera@lastkt.mx", phone: "8180001451", password: PASSWORD },
    venue: { name: "Complejo Las TKT", address: "Av. Las Torres 1450, Col. Industrial, Monterrey, N.L.", fields: 4, modality: "7v7" },
  })
  await admin.patch("/instance", { name: "Las TKT", short: "LT", color: "#d7182a", city: "Monterrey, N.L.", contactEmail: "contacto@lastkt.mx", contactPhone: "8180001450", package: "premium", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 180000, arbitraje: 25000, roja: 20000, amarilla: 0 } })
  const [tkt] = await admin.get<any[]>("/venues")
  await admin.patch(`/venues/${tkt.id}`, { lat: 25.6866, lng: -100.3161, hours: "Lunes a domingo, 8:00 a 23:00", services: ["estacionamiento", "vestidores", "baños", "iluminacion", "cafeteria"], phone: "8180001450" })
  for (const f of tkt.fields) await admin.patch(`/fields/${f.id}`, { lights: true })
  const norte = await admin.post("/venues", { name: "Unidad Deportiva Norte", address: "Calle Río Bravo s/n, San Nicolás de los Garza, N.L.", lat: 25.7441, lng: -100.3022, hours: "Sábados y domingos, 7:00 a 15:00", services: ["estacionamiento", "baños"] })
  const campoA = await admin.post(`/venues/${norte.id}/fields`, { name: "Campo A", surface: "natural", modalities: ["11v11"] })
  await admin.post(`/fields/${tkt.fields[3].id}/blocks`, { date: iso(addDays(today, 2)), reason: "Cambio de pasto sintético" })

  console.log("2/7 Árbitros")
  await staff("arbitro", "Carlos Ruiz", "carlos.ruiz@lastkt.mx")
  await staff("arbitro", "Miguel Ángel Treviño", "miguel.trevino@lastkt.mx")

  console.log("3/7 Liga Nocturna 7v7 (10 equipos, jornada de hoy)")
  const ligaA = await admin.post("/leagues", { name: "Liga Nocturna 7v7", modality: "7v7", category: "varonil", venueId: tkt.id, description: "Entre semana, 3 horarios en 2 canchas." })
  const startA = addDays(today, -7 * 7)
  const seasonA = await admin.post("/seasons", {
    leagueId: ligaA.id,
    name: "Apertura 2026",
    config: { slots: 10, playoffs: { qualified: 4, drawTiebreak: "penales" }, promotion: { relegated: 2 }, roster: { minPlayers: 7, maxPlayers: 15 } },
    schedule: { startDate: iso(startA), days: [{ weekday: today.getDay(), firstTime: "19:00", slotMinutes: 60, slots: 3, fields: [tkt.fields[0].id, tkt.fields[1].id] }], excludedDates: [] },
  })
  const rosterA = new Map<string, string[]>()
  const teamIdsA: Record<string, string> = {}
  const teamOf: Record<string, string> = {}
  for (const t of leagueA) {
    const st = await admin.post(`/seasons/${seasonA.id}/teams`, { team: { name: t.name, short: t.short, primaryColor: t.primary, secondaryColor: t.secondary } })
    teamIdsA[t.name] = st.id
    teamOf[st.id] = st.teamId
    rosterA.set(st.id, [])
  }
  const tigres = (await admin.get(`/seasons/${seasonA.id}`)).teams.find((t: any) => t.name === "Tigres FC")
  await staff("dt", "Jorge Medina", "jorge.medina@lastkt.mx", tigres.teamId)

  console.log("4/7 Jugadores con foto (puede tardar un minuto)")
  let luisId = ""
  for (const [ti, t] of leagueA.entries()) {
    const stId = teamIdsA[t.name]!
    for (let i = 0; i < 9; i++) {
      const isLuis = t.name === "Tigres FC" && i === 7
      const name = isLuis ? "Luis Ángel Ramírez" : `${firstNames[(ti * 7 + i * 3) % 20]} ${lastNames[(ti * 5 + i * 7) % 20]}`
      const p = await player(teamOf[stId]!, name, i === 0 ? 1 : i + 2, positions[i]!, t.primary, isLuis ? { email: "luis.angel@lastkt.mx" } : {})
      if (isLuis) luisId = p.playerId
      rosterA.get(stId)!.push(p.playerId)
    }
  }
  // Un jugador invitado sin registrarse y uno registrado sin validar (para la pantalla de validación)
  await admin.post("/invites", { name: "Tomás Aguilar", contact: "8129990001", role: "jugador", teamId: tigres.teamId, number: 17, position: "MED" })
  await validateAll()
  await player(tigres.teamId, "Kevin Morales", 11, "DEL", "#ea580c")

  console.log("5/7 Calendario y jornadas jugadas")
  await admin.post(`/seasons/${seasonA.id}/calendar`)
  await admin.post(`/seasons/${seasonA.id}/publish`)
  const roundsA = await admin.get<any[]>(`/seasons/${seasonA.id}/rounds`)
  const todayIso = iso(today)
  for (const r of roundsA) for (const m of r.matches) if (m.date < todayIso) await playMatch(m, rosterA, { cards: true })
  // Hoy: un partido ya en vivo
  const todays = roundsA.flatMap((r) => r.matches).filter((m: any) => m.date === todayIso)
  const live = todays.find((m: any) => m.homeId !== teamIdsA["Tigres FC"] && m.awayId !== teamIdsA["Tigres FC"])
  if (live) {
    const d = await admin.get(`/matches/${live.id}`)
    const present = (side: "home" | "away") => (d.eligible[side] as any[]).filter((p) => p.eligible).map((p) => p.playerId).slice(0, 8)
    await admin.post(`/matches/${live.id}/checkin`, { seasonTeamId: live.homeId, playerIds: present("home") })
    await admin.post(`/matches/${live.id}/checkin`, { seasonTeamId: live.awayId, playerIds: present("away") })
    await admin.post(`/matches/${live.id}/start`, { period: "1T" })
    await admin.post(`/matches/${live.id}/events`, { type: "gol", minute: 12, seasonTeamId: live.homeId, playerId: present("home").at(-1), syncId: randomUUID() })
  }

  console.log("6/7 Liga Dominical 11v11 (ida y vuelta)")
  const ligaB = await admin.post("/leagues", { name: "Liga Dominical 11v11", modality: "11v11", category: "varonil", venueId: norte.id })
  const lastSunday = addDays(today, -today.getDay() || -7)
  const seasonB = await admin.post("/seasons", {
    leagueId: ligaB.id,
    name: "Apertura 2026",
    config: { slots: 6, doubleRound: true, playoffs: { qualified: 4, series: "unico", drawTiebreak: "penales" }, promotion: { relegated: 1 } },
    schedule: { startDate: iso(addDays(lastSunday, -21)), days: [{ weekday: 0, firstTime: "08:00", slotMinutes: 120, slots: 3, fields: [campoA.id] }], excludedDates: [] },
  })
  const rosterB = new Map<string, string[]>()
  for (const [ti, t] of leagueB.entries()) {
    const st = await admin.post(`/seasons/${seasonB.id}/teams`, { team: { name: t.name, short: t.short, primaryColor: t.primary, secondaryColor: t.secondary } })
    const ids: string[] = []
    for (let i = 0; i < 9; i++) ids.push((await player(st.teamId, `${firstNames[(ti * 3 + i * 7) % 20]} ${lastNames[(ti * 11 + i * 3) % 20]}`, i === 0 ? 1 : i + 2, positions[i]!, t.primary)).playerId)
    if (t.name === "Pumas Kaibil") {
      await admin.post(`/season-teams/${st.id}/roster`, { playerId: luisId, number: 19, position: "DEL" })
      ids.push(luisId)
    }
    rosterB.set(st.id, ids)
  }
  await validateAll()
  await admin.post(`/seasons/${seasonB.id}/calendar`)
  await admin.post(`/seasons/${seasonB.id}/publish`)
  for (const r of await admin.get<any[]>(`/seasons/${seasonB.id}/rounds`)) for (const m of r.matches) if (m.date < todayIso) await playMatch(m, rosterB)

  console.log("7/7 Pagos")
  const summary = await admin.get(`/seasons/${seasonA.id}/payments/summary`)
  for (const [i, t] of summary.teams.entries()) {
    if (i % 4 === 3) continue
    const account = await admin.get(`/season-teams/${t.seasonTeamId}/account`)
    for (const p of account.items) if (p.concept === "inscripcion" || i % 2 === 0) await admin.post(`/payments/${p.id}/pay`, { method: i % 3 ? "efectivo" : "transferencia" })
  }

  console.log("\nDemo lista. Cuentas (contraseña demo1234):")
  console.log("  adrian.olvera@lastkt.mx  administrador")
  console.log("  carlos.ruiz@lastkt.mx    árbitro")
  console.log("  jorge.medina@lastkt.mx   DT de Tigres FC")
  console.log("  luis.angel@lastkt.mx     jugador (Tigres FC y Pumas Kaibil)")
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
