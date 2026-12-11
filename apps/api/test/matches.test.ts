import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { SeasonConfig } from "@kaibil/contracts"
import { schema as s } from "@kaibil/db"
import { hashPassword } from "../src/auth/crypto"
import { setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let ref: Client
let other: Client
let anon: Client
let seasonId: string
let fieldId: string
let refId: string
const T = { home: "", away: "" }
const P: Record<"home" | "away", string[]> = { home: [], away: [] }
let regularRound: string
let playoffRound: string
let n = 0

const ev = (type: string, team: "home" | "away", player?: string, extra: object = {}) => ({ type, seasonTeamId: T[team], playerId: player, syncId: randomUUID(), ...extra })

async function match(roundId = regularRound, hours = 1) {
  const [m] = await h.db
    .insert(s.matches)
    .values({ seasonId, roundId, homeId: T.home, awayId: T.away, fieldId, startsAt: new Date(Date.UTC(2027, 0, 9, 23 + n++ * hours)) })
    .returning()
  await h.db.insert(s.matchReferees).values({ matchId: m!.id, userId: refId })
  return m!.id
}

async function user(name: string, email: string, role: "arbitro") {
  const [u] = await h.db.insert(s.users).values({ name, email, phone: `81900000${String(n++).padStart(2, "0")}`, passwordHash: await hashPassword("clave-segura-1") }).returning()
  await h.db.insert(s.userRoles).values({ userId: u!.id, role })
  const c = h.client()
  await c.post("/auth/login", { identifier: email, password: "clave-segura-1" })
  return { id: u!.id, client: c }
}

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  anon = h.client()
  await admin.patch("/instance", { name: "Las TKT", short: "LT", color: "#d7182a", city: "", package: "premium", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 180000, arbitraje: 25000, roja: 20000, amarilla: 0 } })
  fieldId = (await admin.get("/venues")).body[0].fields[0].id
  const [league] = await h.db.insert(s.leagues).values({ name: "Liga 7v7", modality: "7v7", category: "varonil" }).returning()
  const config = SeasonConfig.parse({ match: { minPlayers: 5 }, playoffs: { qualified: 4, drawTiebreak: "penales", minAttendance: 1 }, forfeit: { pointsDeduction: 1 } })
  const [season] = await h.db.insert(s.seasons).values({ leagueId: league!.id, name: "Apertura", startDate: "2027-01-09", status: "en_curso", config }).returning()
  seasonId = season!.id
  for (const side of ["home", "away"] as const) {
    const [team] = await h.db.insert(s.teams).values({ name: side === "home" ? "Tigres" : "Leones", short: side === "home" ? "TIG" : "LEO", primaryColor: "#ea580c", secondaryColor: "#111827" }).returning()
    const [st] = await h.db.insert(s.seasonTeams).values({ seasonId, teamId: team!.id }).returning()
    T[side] = st!.id
    for (let i = 1; i <= 8; i++) {
      const [p] = await h.db.insert(s.players).values({ name: `${side === "home" ? "Tigre" : "León"} ${i}` }).returning()
      await h.db.insert(s.rosters).values({ seasonTeamId: st!.id, seasonId, playerId: p!.id, number: i, status: i === 8 ? "pendiente" : "activo" })
      P[side].push(p!.id)
    }
  }
  regularRound = (await h.db.insert(s.rounds).values({ seasonId, number: 1 }).returning())[0]!.id
  playoffRound = (await h.db.insert(s.rounds).values({ seasonId, number: 20, phase: "semi" }).returning())[0]!.id
  // Tigre 7 trae una roja de antes: le falta 1 partido
  await h.db.insert(s.sanctions).values({ seasonId, playerId: P.home[6]!, seasonTeamId: T.home, kind: "roja", games: 1, remaining: 1, reason: "Roja anterior" })
  await h.db.update(s.rosters).set({ status: "suspendido" }).where(eq(s.rosters.playerId, P.home[6]!))
  ;({ id: refId, client: ref } = await user("Carlos Ruiz", "carlos@x.mx", "arbitro"))
  ;({ client: other } = await user("Otro Árbitro", "otro@x.mx", "arbitro"))
})
afterAll(async () => {
  await h?.stop()
})

describe("partido en vivo", () => {
  let id: string

  beforeAll(async () => {
    id = await match()
    // Tigre 1 ya tenía 2 amarillas en un partido firmado: la tercera lo suspende
    const prev = await match()
    await h.db.insert(s.matchEvents).values([0, 1].map(() => ({ matchId: prev, type: "amarilla" as const, seasonTeamId: T.home, playerId: P.home[0]! })))
    await h.db.update(s.matches).set({ status: "validado", signedAt: new Date() }).where(eq(s.matches.id, prev))
  })

  it("solo el árbitro asignado ve la elegibilidad y captura", async () => {
    expect((await other.post(`/matches/${id}/checkin`, { seasonTeamId: T.home, playerIds: [] })).status).toBe(403)
    expect((await anon.get(`/matches/${id}`)).body.eligible).toBeUndefined()
    const eligible = (await ref.get(`/matches/${id}`)).body.eligible.home
    expect(eligible.find((p: { name: string }) => p.name === "Tigre 7")).toMatchObject({ eligible: false, reason: "Suspendido" })
    expect(eligible.find((p: { name: string }) => p.name === "Tigre 8")).toMatchObject({ eligible: false, reason: "Registro sin validar" })
  })

  it("el pase de lista rechaza suspendidos y pendientes (ROADMAP 4.11)", async () => {
    const res = await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.home, playerIds: P.home.slice(0, 7) })
    expect(res.body.error.code).toBe("jugador_no_elegible")
    expect(res.body.error.message).toContain("Tigre 7 (Suspendido)")
  })

  it("no inicia sin el mínimo de jugadores presentes", async () => {
    await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.home, playerIds: P.home.slice(0, 6) })
    await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.away, playerIds: P.away.slice(0, 4) })
    expect((await ref.post(`/matches/${id}/start`, { period: "1T" })).body.error.code).toBe("faltan_jugadores")
    await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.away, playerIds: P.away.slice(0, 6) })
    expect((await ref.post(`/matches/${id}/start`, { period: "1T" })).body).toEqual({ status: "en_vivo", period: "1T" })
  })

  it("eventos: goles, autogol, reenvío sin duplicar y deshacer", async () => {
    const goal = ev("gol", "home", P.home[2], { minute: 10 })
    expect((await ref.post(`/matches/${id}/events`, goal)).body.score).toEqual({ home: 1, away: 0 })
    const again = await ref.post(`/matches/${id}/events`, goal)
    expect(again.body.duplicate).toBe(true)
    const own = await ref.post(`/matches/${id}/events`, ev("autogol", "away", P.away[1], { minute: 15 }))
    expect(own.body.score).toEqual({ home: 2, away: 0 })
    expect((await ref.req("DELETE", `/matches/${id}/events/${own.body.event.id}`)).body.score).toEqual({ home: 1, away: 0 })
    expect((await ref.post(`/matches/${id}/events`, ev("gol", "home", P.home[6]))).body.error.code).toBe("jugador_ausente")
    expect((await ref.post(`/matches/${id}/events`, ev("azul", "home", P.home[2]))).body.error.code).toBe("tarjeta_azul_inactiva")
    expect((await ref.post(`/matches/${id}/events`, ev("gol", "home", P.home[2], { relatedPlayerId: P.home[3] }))).body.error.code).toBe("asistencias_inactivas")
    expect((await ref.post(`/matches/${id}/events`, ev("gol", "home", P.away[2]))).body.error.code).toBe("jugador_invalido")
  })

  it("medio tiempo, segundo tiempo, tarjetas y fin", async () => {
    expect((await ref.post(`/matches/${id}/start`, { period: "2T" })).body.error.code).toBe("estado_invalido")
    await ref.post(`/matches/${id}/halftime`)
    await ref.post(`/matches/${id}/start`, { period: "2T" })
    await ref.post(`/matches/${id}/events`, ev("roja", "away", P.away[0], { minute: 30 }))
    await ref.post(`/matches/${id}/events`, ev("amarilla", "home", P.home[0], { minute: 35 }))
    await ref.post(`/matches/${id}/events`, ev("gol", "away", P.away[3], { minute: 40 }))
    expect((await ref.post(`/matches/${id}/finish`)).body.status).toBe("finalizado")
    expect((await anon.get(`/matches/${id}`)).body).toMatchObject({ homeGoals: 1, awayGoals: 1, status: "finalizado" })
  })

  it("en fase regular no hay penales si la liga no da punto extra", async () => {
    expect((await ref.post(`/matches/${id}/penalties`, { homePens: 4, awayPens: 3 })).body.error.code).toBe("penales_inactivos")
  })

  it("firmar: cumple el suspendido, suspende por roja y por 3 amarillas, cobra arbitraje y multa", async () => {
    const res = await ref.post(`/matches/${id}/sign`, { notes: "Sin incidentes" })
    expect(res.status).toBe(200)
    expect(res.body.result).toBe("Tigres 1-1 Leones")
    expect(res.body.sanctions.map((x: { kind: string; playerId: string }) => [x.kind, x.playerId]).sort()).toEqual([["amarillas", P.home[0]], ["roja", P.away[0]]].sort())
    const roster = await h.db.select({ playerId: s.rosters.playerId, status: s.rosters.status }).from(s.rosters).where(eq(s.rosters.seasonId, seasonId))
    const status = (pid: string) => roster.find((r) => r.playerId === pid)!.status
    expect(status(P.home[6]!)).toBe("activo") // cumplió
    expect(status(P.away[0]!)).toBe("suspendido")
    expect(status(P.home[0]!)).toBe("suspendido")
    const pays = await h.db.select().from(s.payments).where(eq(s.payments.matchId, id))
    expect(pays.map((p) => [p.concept, p.amount]).sort()).toEqual([["arbitraje", 25000], ["arbitraje", 25000], ["multa", 20000]])
    expect((await ref.post(`/matches/${id}/sign`)).body.error.code).toBe("partido_cerrado")
    expect((await ref.post(`/matches/${id}/events`, ev("gol", "home", P.home[2]))).body.error.code).toBe("partido_cerrado")
  })

  it("el suspendido no pasa lista en el siguiente partido", async () => {
    const next = await match()
    const res = await ref.post(`/matches/${next}/checkin`, { seasonTeamId: T.away, playerIds: [P.away[0]] })
    expect(res.body.error.code).toBe("jugador_no_elegible")
  })

  it("el admin corrige: se quita la roja, se borra la suspensión y se cancela la multa (ROADMAP 5.5)", async () => {
    expect((await ref.req("PUT", `/matches/${id}/result`, { events: [], reason: "Prueba" })).status).toBe(403)
    const events = [ev("gol", "home", P.home[2]), ev("gol", "away", P.away[3]), ev("gol", "away", P.away[4]), ev("amarilla", "home", P.home[0])]
    const res = await admin.req("PUT", `/matches/${id}/result`, { events, reason: "La roja fue para otro jugador del banco" })
    expect(res.body.score).toEqual({ home: 1, away: 2 })
    const [roster] = await h.db.select({ status: s.rosters.status }).from(s.rosters).where(eq(s.rosters.playerId, P.away[0]!))
    expect(roster!.status).toBe("activo")
    const multa = await h.db.select().from(s.payments).where(and(eq(s.payments.matchId, id), eq(s.payments.concept, "multa")))
    expect(multa[0]!.status).toBe("cancelado")
    expect((await admin.get("/audit?entity=match")).body.items[0]).toMatchObject({ action: "corrigio_resultado", reason: "La roja fue para otro jugador del banco" })
  })
})

describe("captura rápida y no presentación", () => {
  it("captura rápida al final: marcador desde los eventos, sin minuto", async () => {
    const id = await match()
    const res = await ref.post(`/matches/${id}/quick-result`, { events: [ev("gol", "home", P.home[1]), ev("gol", "home", P.home[1]), ev("penal", "away", P.away[2])] })
    expect(res.body.score).toEqual({ home: 2, away: 1 })
    expect((await anon.get(`/matches/${id}`)).body.events.every((e: { minute: number | null }) => e.minute === null)).toBe(true)
    expect((await ref.post(`/matches/${id}/sign`)).status).toBe(200)
  })

  it("no presentación: marcador de reglamento, resta de puntos y conteo", async () => {
    const id = await match()
    const res = await ref.post(`/matches/${id}/forfeit`, { absentSeasonTeamId: T.away, reason: "No llegó a la tolerancia" })
    expect(res.body).toEqual({ homeGoals: 3, awayGoals: 0, forfeits: 1 })
    expect((await anon.get(`/matches/${id}`)).body).toMatchObject({ status: "forfeit", forfeitBy: T.away })
    const adj = await h.db.select().from(s.tableAdjustments).where(eq(s.tableAdjustments.seasonTeamId, T.away))
    expect(adj[0]!.points).toBe(-1)
  })

  it("suspender un partido por lluvia y luego reprogramarlo", async () => {
    const id = await match()
    expect((await admin.post(`/matches/${id}/status`, { status: "suspendido", reason: "Lluvia" })).body.status).toBe("suspendido")
    const res = await admin.patch(`/matches/${id}/schedule`, { date: "2027-02-20", time: "10:00", fieldId, reason: "Reposición por lluvia" })
    expect(res.status).toBe(200)
    expect((await anon.get(`/matches/${id}`)).body.status).toBe("reprogramado")
  })
})

describe("liguilla", () => {
  it("decisión 8: sin el mínimo de partidos asistidos no juega la liguilla", async () => {
    const id = await match(playoffRound)
    const eligible = (await ref.get(`/matches/${id}`)).body.eligible.home
    // Tigre 2 pasó lista en el partido en vivo; Tigre 7 (suspendido entonces) en ninguno.
    // La captura rápida no cuenta como asistencia: no hubo pase de lista.
    expect(eligible.find((p: { name: string }) => p.name === "Tigre 2")).toMatchObject({ eligible: true, attended: 1 })
    expect(eligible.find((p: { name: string }) => p.name === "Tigre 7")).toMatchObject({ eligible: false, reason: "Asistió a 0 de 1 partidos requeridos" })
    const res = await ref.post(`/matches/${id}/quick-result`, { events: [ev("gol", "home", P.home[6])] })
    expect(res.body.error.code).toBe("jugador_no_elegible")
  })

  it("empate en liguilla por penales: no se firma sin la tanda", async () => {
    const id = await match(playoffRound)
    await ref.post(`/matches/${id}/quick-result`, { events: [ev("gol", "home", P.home[1]), ev("gol", "away", P.away[1])] })
    expect((await ref.post(`/matches/${id}/sign`)).body.error.code).toBe("faltan_penales")
    expect((await ref.post(`/matches/${id}/penalties`, { homePens: 3, awayPens: 3 })).body.error.code).toBe("penales_empatados")
    expect((await ref.post(`/matches/${id}/penalties`, { homePens: 5, awayPens: 4 })).body).toEqual({ home: 5, away: 4 })
    expect((await ref.post(`/matches/${id}/sign`)).body.result).toBe("Tigres 1-1 Leones (penales 5-4)")
  })
})

describe("agenda", () => {
  it("el árbitro ve solo sus partidos; la fecha es local", async () => {
    const mine = (await ref.get("/matches?mine=true")).body
    expect(mine.length).toBeGreaterThan(0)
    expect((await other.get("/matches?mine=true")).body).toEqual([])
    const day = (await anon.get("/matches?date=2027-01-09")).body
    expect(day.every((m: { date: string }) => m.date === "2027-01-09")).toBe(true)
  })
})

describe("listado para el calendario", () => {
  it("un mes completo llega entero aunque pase de 300 partidos; filtra por liga; rechaza rangos largos", async () => {
    // 350 partidos en marzo de 2027, sin cancha (no chocan entre sí)
    await h.db.insert(s.matches).values(Array.from({ length: 350 }, (_, i) => ({ seasonId, roundId: regularRound, homeId: T.home, awayId: T.away, startsAt: new Date(Date.UTC(2027, 2, 1 + (i % 28), 18, i)) })))
    const month = await anon.get("/matches?from=2027-03-01&to=2027-03-31")
    expect(month.body).toHaveLength(350)
    const [otherLeague] = await h.db.insert(s.leagues).values({ name: "Liga sin partidos", modality: "7v7", category: "varonil" }).returning()
    expect((await anon.get(`/matches?from=2027-03-01&to=2027-03-31&leagueId=${otherLeague!.id}`)).body).toEqual([])
    const own = (await anon.get(`/matches?from=2027-03-01&to=2027-03-31&leagueId=${month.body[0].leagueId}`)).body
    expect(own).toHaveLength(350)
    expect((await anon.get("/matches?from=2027-03-01&to=2027-06-30")).status).toBe(400)
    expect((await anon.get("/matches?from=2027-03-31&to=2027-03-01")).status).toBe(400)
  })
})

describe("deshacer del árbitro", () => {
  it("anula el último evento registrado aunque su minuto sea anterior", async () => {
    const id = await match()
    await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.home, playerIds: P.home.slice(0, 6) })
    await ref.post(`/matches/${id}/checkin`, { seasonTeamId: T.away, playerIds: P.away.slice(0, 6) })
    await ref.post(`/matches/${id}/start`, { period: "1T" })
    await ref.post(`/matches/${id}/events`, ev("gol", "home", P.home[1], { minute: 20 }))
    await ref.post(`/matches/${id}/events`, ev("amarilla", "away", P.away[1], { minute: 12 }))
    const undo = await ref.post(`/matches/${id}/events/undo`)
    expect(undo.status).toBe(200)
    expect(undo.body.event.type).toBe("amarilla")
    expect(undo.body.score).toEqual({ home: 1, away: 0 })
    expect((await ref.post(`/matches/${id}/events/undo`)).body.event.type).toBe("gol")
    expect((await ref.post(`/matches/${id}/events/undo`)).status).toBe(404)
    expect((await other.post(`/matches/${id}/events/undo`)).status).toBe(403)
  })
})
