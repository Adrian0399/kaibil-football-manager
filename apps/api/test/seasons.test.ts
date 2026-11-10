import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema as s } from "@kaibil/db"
import { setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let anon: Client
let fields: { id: string; name: string }[]
let leagueId: string
let seasonId: string
const refIds: string[] = []

// 2027-01-09 es sábado
const SAT = "2027-01-09"
const saturday = (f: string[], slots = 4) => ({ weekday: 6, firstTime: "17:00", slotMinutes: 60, slots, fields: f })
const team = (i: number) => ({ team: { name: `Equipo ${i}`, short: `E${i}`, primaryColor: "#112233", secondaryColor: "#ffffff" } })

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  anon = h.client()
  fields = (await admin.get("/venues")).body[0].fields
  for (const [i, name] of ["Carlos Ruiz", "Miguel Treviño"].entries()) {
    const [u] = await h.db.insert(s.users).values({ name, email: `ref${i}@x.mx`, phone: `811000000${i}`, passwordHash: "x" }).returning()
    await h.db.insert(s.userRoles).values({ userId: u!.id, role: "arbitro" })
    refIds.push(u!.id)
  }
})
afterAll(async () => {
  await h?.stop()
})

describe("ligas", () => {
  it("alta, nombre único y descenso válido", async () => {
    const res = await admin.post("/leagues", { name: "Liga Sabatina 7v7", modality: "7v7", category: "varonil" })
    expect(res.status).toBe(201)
    leagueId = res.body.id
    expect((await admin.post("/leagues", { name: "Liga Sabatina 7v7", modality: "7v7", category: "varonil" })).body.error.code).toBe("liga_repetida")
    expect((await admin.patch(`/leagues/${leagueId}`, { relegatesTo: leagueId })).body.error.code).toBe("descenso_invalido")
    const list = (await anon.get("/leagues")).body
    expect(list[0]).toMatchObject({ name: "Liga Sabatina 7v7", currentSeason: null })
  })
})

describe("temporada", () => {
  it("rechaza canchas que no admiten la modalidad", async () => {
    const venueId = (await admin.get("/venues")).body[0].id
    const small = (await admin.post(`/venues/${venueId}/fields`, { name: "Cancha Rápida", surface: "cemento", modalities: ["5v5"] })).body
    const res = await admin.post("/seasons", { leagueId, name: "Apertura 2027", config: {}, schedule: { startDate: SAT, days: [saturday([small.id])] } })
    expect(res.body.error.code).toBe("cancha_incompatible")
  })

  it("se crea con cupos, horarios y una fecha excluida", async () => {
    const res = await admin.post("/seasons", {
      leagueId,
      name: "Apertura 2027",
      config: { slots: 10, playoffs: { qualified: 4 } },
      schedule: { startDate: SAT, days: [saturday([fields[0]!.id, fields[1]!.id])], excludedDates: ["2027-01-16"] },
    })
    expect(res.status).toBe(201)
    seasonId = res.body.id
    expect(res.body.status).toBe("inscripciones")
    const detail = (await anon.get(`/seasons/${seasonId}`)).body
    expect(detail.schedule).toEqual({ startDate: SAT, days: [saturday([fields[0]!.id, fields[1]!.id])], excludedDates: ["2027-01-16"] })
  })

  it("una liga no tiene dos temporadas abiertas", async () => {
    const res = await admin.post("/seasons", { leagueId, name: "Clausura 2027", config: {}, schedule: { startDate: SAT, days: [saturday([fields[0]!.id])] } })
    expect(res.body.error.code).toBe("temporada_abierta")
  })
})

describe("inscripción (ROADMAP 5.6)", () => {
  it("al llenarse los cupos, el resto queda en lista de espera", async () => {
    for (let i = 1; i <= 11; i++) expect((await admin.post(`/seasons/${seasonId}/teams`, team(i))).status).toBe(201)
    const teams = (await anon.get(`/seasons/${seasonId}`)).body.teams
    expect(teams.filter((t: { status: string }) => t.status === "inscrito")).toHaveLength(10)
    expect(teams.find((t: { name: string }) => t.name === "Equipo 11").status).toBe("lista_espera")
    const dup = await admin.post(`/seasons/${seasonId}/teams`, { teamId: teams[0].teamId })
    expect(dup.body.error.code).toBe("ya_inscrito")
  })
})

describe("calendario", () => {
  it("vista previa: capacidad, 9 jornadas y la fecha excluida recorre la jornada 2", async () => {
    const p = (await admin.get(`/seasons/${seasonId}/calendar/preview`)).body
    expect(p.capacity).toMatchObject({ needed: 5, available: 8, fits: true })
    expect(p.rounds).toHaveLength(9)
    expect(p.rounds.every((r: { matches: unknown[] }) => r.matches.length === 5)).toBe(true)
    expect(p.rounds[0].matches[0].date).toBe(SAT)
    expect(p.rounds[1].matches[0].date).toBe("2027-01-23")
    expect(p.skippedWeeks).toEqual([expect.objectContaining({ weekStart: "2027-01-16", round: 2 })])
  })

  it("genera el borrador en hora local (19:00 en Monterrey = 01:00 UTC) con árbitros sin traslapes", async () => {
    const res = await admin.post(`/seasons/${seasonId}/calendar`)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ matches: 45, rounds: 9, refereesAssigned: 45 })
    const rounds = (await anon.get(`/seasons/${seasonId}/rounds`)).body
    const first = rounds[0].matches
    expect(first.map((m: { time: string }) => m.time)).toEqual(["17:00", "17:00", "18:00", "18:00", "19:00"])
    const m19 = first.find((m: { time: string }) => m.time === "19:00")
    const [row] = await h.db.select({ startsAt: s.matches.startsAt }).from(s.matches).where(eq(s.matches.id, m19.id))
    expect(row!.startsAt!.toISOString()).toBe("2027-01-10T01:00:00.000Z")
    // Dos partidos a la misma hora llevan árbitros distintos
    const at17 = first.filter((m: { time: string }) => m.time === "17:00").map((m: { refereeId: string }) => m.refereeId)
    expect(new Set(at17).size).toBe(2)
  })

  it("dar de baja antes de publicar sube al de la lista de espera y descarta el borrador", async () => {
    const teams = (await anon.get(`/seasons/${seasonId}`)).body.teams
    const res = await admin.del(`/seasons/${seasonId}/teams/${teams[0].id}`)
    expect(res.body.promoted).toBe(teams.find((t: { name: string }) => t.name === "Equipo 11").id)
    expect((await anon.get(`/seasons/${seasonId}`)).body.status).toBe("inscripciones")
    expect((await anon.get(`/seasons/${seasonId}/rounds`)).body).toEqual([])
    expect((await admin.post(`/seasons/${seasonId}/calendar`)).body.matches).toBe(45)
  })

  it("publicar avisa y congela horarios y cupos; las reglas de puntos sí cambian", async () => {
    expect((await admin.post(`/seasons/${seasonId}/publish`)).body.status).toBe("en_curso")
    expect((await admin.get("/notifications")).body.items[0].title).toBe("Calendario publicado")
    const detail = (await anon.get(`/seasons/${seasonId}`)).body
    expect((await admin.patch(`/seasons/${seasonId}`, { schedule: detail.schedule })).body.error.code).toBe("calendario_publicado")
    expect((await admin.patch(`/seasons/${seasonId}`, { config: { ...detail.config, slots: 12 } })).body.error.code).toBe("calendario_publicado")
    const ok = await admin.patch(`/seasons/${seasonId}`, { config: { ...detail.config, points: { win: 3, draw: 1, loss: 0, shootoutBonus: 1 } } })
    expect(ok.status).toBe(200)
    expect((await admin.post(`/seasons/${seasonId}/teams`, team(99))).body.error.code).toBe("inscripciones_cerradas")
  })
})

describe("mover partidos (ROADMAP 4.7 y 5.2)", () => {
  let matches: { id: string; time: string; fieldId: string; refereeId: string; date: string }[]

  beforeAll(async () => {
    matches = (await anon.get(`/seasons/${seasonId}/rounds`)).body[0].matches
  })

  it("con el calendario publicado, el motivo es obligatorio", async () => {
    const res = await admin.patch(`/matches/${matches[4]!.id}/schedule`, { date: SAT, time: "20:00", fieldId: matches[4]!.fieldId })
    expect(res.body.error.fields.reason).toBeDefined()
  })

  it("no deja dos partidos en la misma cancha y hora", async () => {
    const target = matches[0]!
    const res = await admin.patch(`/matches/${matches[4]!.id}/schedule`, { date: SAT, time: target.time, fieldId: target.fieldId, reason: "Prueba" })
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain("cancha ya tiene un partido")
  })

  it("no deja al árbitro en dos partidos a la misma hora", async () => {
    const res = await admin.patch(`/matches/${matches[4]!.id}/schedule`, { date: SAT, time: "17:00", fieldId: fields[2]!.id, refereeId: matches[0]!.refereeId, reason: "Prueba" })
    expect(res.body.error.message).toContain("árbitro tiene otro partido")
  })

  it("no programa en una cancha bloqueada", async () => {
    await admin.post(`/fields/${fields[3]!.id}/blocks`, { date: SAT, reason: "Evento privado" })
    const res = await admin.patch(`/matches/${matches[4]!.id}/schedule`, { date: SAT, time: "20:00", fieldId: fields[3]!.id, reason: "Prueba" })
    expect(res.body.error.message).toContain("bloqueada")
  })

  it("mueve, marca reprogramado, avisa del choque de equipo y queda en la bitácora", async () => {
    const m = matches[4]!
    const res = await admin.patch(`/matches/${m.id}/schedule`, { date: "2027-01-10", time: "10:00", fieldId: fields[2]!.id, reason: "Lluvia el sábado" })
    expect(res.status).toBe(200)
    expect(res.body.warnings).toEqual([])
    const moved = (await anon.get(`/seasons/${seasonId}/rounds`)).body[0].matches.find((x: { id: string }) => x.id === m.id)
    expect(moved).toMatchObject({ date: "2027-01-10", time: "10:00", fieldId: fields[2]!.id, status: "reprogramado" })
    const audit = (await admin.get("/audit?entity=match")).body.items[0]
    expect(audit).toMatchObject({ action: "reprogramo_partido", reason: "Lluvia el sábado" })
    // Otro partido del mismo equipo ese día solo avisa
    const other = matches.find((x) => x.id !== m.id)!
    const warn = await admin.patch(`/matches/${other.id}/schedule`, { date: "2027-01-10", time: "12:00", fieldId: fields[2]!.id, reason: "Prueba" })
    expect(warn.status).toBe(200)
  })
})

describe("dos ligas en las mismas canchas (ROADMAP 12.1)", () => {
  it("la segunda liga usa solo los horarios libres", async () => {
    const other = (await admin.post("/leagues", { name: "Liga Nocturna 7v7", modality: "7v7", category: "varonil" })).body
    const season = (await admin.post("/seasons", { leagueId: other.id, name: "Apertura 2027", config: { slots: 6 }, schedule: { startDate: SAT, days: [saturday([fields[0]!.id, fields[1]!.id])] } })).body
    for (let i = 1; i <= 6; i++) await admin.post(`/seasons/${season.id}/teams`, team(100 + i))
    expect((await admin.post(`/seasons/${season.id}/calendar`)).status).toBe(201)
    const all = await h.db.select({ fieldId: s.matches.fieldId, startsAt: s.matches.startsAt }).from(s.matches)
    const keys = all.map((m) => `${m.fieldId}|${m.startsAt!.toISOString()}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe("visibilidad y clonación", () => {
  it("una temporada privada pide sesión", async () => {
    const detail = (await admin.get(`/seasons/${seasonId}`)).body
    await admin.patch(`/seasons/${seasonId}`, { config: { ...detail.config, public: false } })
    expect((await anon.get(`/seasons/${seasonId}/rounds`)).status).toBe(401)
    expect((await admin.get(`/seasons/${seasonId}/rounds`)).status).toBe(200)
    await admin.patch(`/seasons/${seasonId}`, { config: { ...detail.config, public: true } })
  })

  it("clonar copia reglas, horarios y equipos inscritos", async () => {
    await h.db.update(s.seasons).set({ status: "cerrada" }).where(eq(s.seasons.id, seasonId))
    const res = await admin.post(`/seasons/${seasonId}/clone`, { name: "Clausura 2027", startDate: "2027-07-03", teams: true })
    expect(res.status).toBe(201)
    const next = (await anon.get(`/seasons/${res.body.id}`)).body
    expect(next.status).toBe("inscripciones")
    expect(next.teams).toHaveLength(10)
    expect(next.config.points.shootoutBonus).toBe(1)
    expect(next.schedule.days).toEqual([saturday([fields[0]!.id, fields[1]!.id])])
    expect(next.schedule.excludedDates).toEqual([])
    const league = (await anon.get(`/leagues/${leagueId}`)).body
    expect(league.seasons.map((x: { name: string }) => x.name)).toEqual(["Apertura 2027", "Clausura 2027"])
  })
})
