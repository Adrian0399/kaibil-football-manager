import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema as s } from "@kaibil/db"
import { hashPassword } from "../src/auth/crypto"
import { setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let anon: Client
let fieldId: string
let leagueN = 0
const players = new Map<string, string[]>() // seasonTeamId → jugadores

/** Liga + temporada + equipos (con 3 jugadores activos cada uno) + calendario publicado. */
async function season(teamNames: string[], config: object) {
  const league = (await admin.post("/leagues", { name: `Liga ${++leagueN}`, modality: "7v7", category: "varonil" })).body
  const sz = (await admin.post("/seasons", { leagueId: league.id, name: "Apertura", config, schedule: { startDate: "2027-01-09", days: [{ weekday: 6, firstTime: "08:00", slotMinutes: 60, slots: 8, fields: [fieldId] }] } })).body
  expect(sz.id).toBeDefined()
  const ids: Record<string, string> = {}
  for (const name of teamNames) {
    const st = (await admin.post(`/seasons/${sz.id}/teams`, { team: { name, short: name.slice(0, 3).toUpperCase(), primaryColor: "#123456", secondaryColor: "#ffffff" } })).body
    ids[name] = st.id
    const list: string[] = []
    for (let i = 1; i <= 3; i++) {
      const [p] = await h.db.insert(s.players).values({ name: `${name} ${i}` }).returning()
      await h.db.insert(s.rosters).values({ seasonTeamId: st.id, seasonId: sz.id, playerId: p!.id, number: i, status: "activo" })
      list.push(p!.id)
    }
    players.set(st.id, list)
  }
  expect((await admin.post(`/seasons/${sz.id}/calendar`)).status).toBe(201)
  expect((await admin.post(`/seasons/${sz.id}/publish`)).status).toBe(200)
  return { seasonId: sz.id as string, leagueId: league.id as string, ids }
}

/** Captura rápida + firma con un marcador dado (goles del primer jugador de cada equipo). */
async function play(matchId: string, homeGoals: number, awayGoals: number, pens?: [number, number]) {
  const m = (await admin.get(`/matches/${matchId}`)).body
  const events = [
    ...Array.from({ length: homeGoals }, () => ({ type: "gol", seasonTeamId: m.homeId, playerId: players.get(m.homeId)![0], syncId: randomUUID() })),
    ...Array.from({ length: awayGoals }, () => ({ type: "gol", seasonTeamId: m.awayId, playerId: players.get(m.awayId)![0], syncId: randomUUID() })),
  ]
  const q = await admin.post(`/matches/${matchId}/quick-result`, { events, ...(pens ? { homePens: pens[0], awayPens: pens[1] } : {}) })
  expect(q.status, JSON.stringify(q.body)).toBe(200)
  const sg = await admin.post(`/matches/${matchId}/sign`)
  expect(sg.status, JSON.stringify(sg.body)).toBe(200)
}

/** Juega toda la fase regular: gana el equipo que aparece antes en `order`. */
async function playRegular(seasonId: string, ids: Record<string, string>, order: string[]) {
  const rounds = (await anon.get(`/seasons/${seasonId}/rounds`)).body
  const rank = (stId: string) => order.indexOf(Object.keys(ids).find((k) => ids[k] === stId)!)
  for (const r of rounds) for (const m of r.matches) await play(m.id, rank(m.homeId) < rank(m.awayId) ? 2 : 0, rank(m.homeId) < rank(m.awayId) ? 0 : 1)
}

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  anon = h.client()
  fieldId = (await admin.get("/venues")).body[0].fields[0].id
  await admin.patch("/instance", { name: "Las TKT", short: "LT", color: "#d7182a", city: "", package: "premium", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 180000, arbitraje: 25000, roja: 20000, amarilla: 0 } })
})
afterAll(async () => {
  await h?.stop()
})

describe("temporada completa con liguilla (4 equipos, penales, tercer lugar)", () => {
  let x: Awaited<ReturnType<typeof season>>

  beforeAll(async () => {
    x = await season(["Águilas", "Búhos", "Cóndores", "Delfines"], { slots: 4, playoffs: { qualified: 4, drawTiebreak: "penales", thirdPlace: true } })
  })

  it("la liguilla no se genera con la fase regular abierta", async () => {
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs`)).body.error.code).toBe("fase_regular_abierta")
  })

  it("tabla: puntos, jornada a jornada, ajuste con motivo y zonas", async () => {
    await playRegular(x.seasonId, x.ids, ["Águilas", "Búhos", "Cóndores", "Delfines"])
    let t = (await anon.get(`/seasons/${x.seasonId}/standings`)).body
    expect(t.rows.map((r: { team: { name: string }; pts: number }) => [r.team.name, r.pts])).toEqual([["Águilas", 9], ["Búhos", 6], ["Cóndores", 3], ["Delfines", 0]])
    expect(t.tiebreakers).toEqual(["pts", "dg", "gf", "h2h"])
    expect((await anon.get(`/seasons/${x.seasonId}/standings?round=1`)).body.rows.every((r: { pj: number }) => r.pj === 1)).toBe(true)

    const adj = await admin.post(`/seasons/${x.seasonId}/adjustments`, { seasonTeamId: x.ids["Búhos"], points: -4, reason: "Alineación indebida en la jornada 2" })
    expect(adj.status).toBe(201)
    t = (await anon.get(`/seasons/${x.seasonId}/standings`)).body
    expect(t.rows.map((r: { team: { name: string } }) => r.team.name)).toEqual(["Águilas", "Cóndores", "Búhos", "Delfines"])
    expect(t.rows[2]).toMatchObject({ pts: 2, adjustment: -4, zone: "liguilla" })
    expect((await anon.get(`/seasons/${x.seasonId}/adjustments`)).body[0].reason).toBe("Alineación indebida en la jornada 2")
  })

  it("estadísticas: goleo y fair play", async () => {
    const st = (await anon.get(`/seasons/${x.seasonId}/stats`)).body
    // De local el ganador mete 2 y de visita 1; Águilas ganó los 3
    expect(st.scorers[0].name).toBe("Águilas 1")
    expect(st.scorers[0].value).toBeGreaterThanOrEqual(3)
    expect(st.fairPlay).toHaveLength(4)
  })

  it("semifinales 1v4 y 2v3; un empate se decide por penales", async () => {
    const b = (await admin.post(`/seasons/${x.seasonId}/playoffs`)).body
    const semis = b.phases[0]
    expect(semis.phase).toBe("semi")
    expect(semis.series.map((y: { better: { name: string }; worse: { name: string } }) => `${y.better.name}-${y.worse.name}`)).toEqual(["Águilas-Delfines", "Cóndores-Búhos"])
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs`)).body.error.code).toBe("estado_invalido")
    // Un partido de liguilla nace sin fecha: programarlo no es reprogramarlo (sin motivo, sigue "programado")
    const game = semis.series[0].games[0].id
    const slot = { date: "2027-06-05", time: "08:00", fieldId }
    expect((await admin.req("PATCH", `/matches/${game}/schedule`, slot)).status).toBe(200)
    expect((await anon.get(`/matches/${game}`)).body).toMatchObject({ status: "programado", date: "2027-06-05", time: "08:00" })
    expect((await admin.req("PATCH", `/matches/${game}/schedule`, { ...slot, time: "09:00" })).body.error.code).toBe("falta_motivo")
    expect((await admin.req("PATCH", `/matches/${game}/schedule`, { ...slot, time: "09:00", reason: "Cambio por lluvia" })).status).toBe(200)
    expect((await anon.get(`/matches/${game}`)).body.status).toBe("reprogramado")
    // El cuadro trae fecha, hora y cancha de cada partido (la lista de la liguilla las muestra)
    const programmed = (await anon.get(`/seasons/${x.seasonId}/playoffs`)).body.phases[0].series[0].games[0]
    expect(programmed).toMatchObject({ date: "2027-06-05", time: "09:00" })
    expect(programmed.field).toEqual(expect.any(String))
    await play(game, 3, 1)
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body).toMatchObject({ done: false, message: "Aún hay series sin decidir" })
    await play(semis.series[1].games[0].id, 1, 1, [3, 4])
    const adv = (await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body
    expect(adv.phase).toBe("final")
    const bracket = (await anon.get(`/seasons/${x.seasonId}/playoffs`)).body
    const final = bracket.phases.find((p: { phase: string }) => p.phase === "final").series[0]
    const third = bracket.phases.find((p: { phase: string }) => p.phase === "tercer_lugar").series[0]
    expect(`${final.better.name}-${final.worse.name}`).toBe("Águilas-Búhos")
    expect(`${third.better.name}-${third.worse.name}`).toBe("Cóndores-Delfines")
    await play(final.games[0].id, 2, 1)
    await play(third.games[0].id, 0, 2)
  })

  it("campeón, subcampeón y tercer lugar; cierre y salón de la fama", async () => {
    const done = (await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body
    expect(done).toMatchObject({ done: true, champion: { name: "Águilas" }, runnerUp: { name: "Búhos" }, third: { name: "Delfines" } })
    const closed = (await admin.post(`/seasons/${x.seasonId}/close`)).body
    expect(closed.champion.name).toBe("Águilas")
    expect((await anon.get(`/leagues/${x.leagueId}/champions`)).body[0]).toMatchObject({ champion: "Águilas", season: "Apertura" })
    expect((await admin.post(`/seasons/${x.seasonId}/close`)).body.error.code).toBe("temporada_cerrada")
  })
})

describe("final al mejor de 3", () => {
  it("crea el juego 2 con el otro de local, luego el 3, y corona", async () => {
    const x = await season(["Halcones", "Jaguares"], { slots: 2, playoffs: { qualified: 2, series: "mejor_de_3", drawTiebreak: "posicion_tabla" } })
    await playRegular(x.seasonId, x.ids, ["Halcones", "Jaguares"])
    const final = (await admin.post(`/seasons/${x.seasonId}/playoffs`)).body.phases[0].series[0]
    await play(final.games[0].id, 1, 0)
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body.createdGames).toBe(1)
    let g = (await anon.get(`/seasons/${x.seasonId}/playoffs`)).body.phases[0].series[0].games
    expect(g[1]).toMatchObject({ game: 2, homeId: x.ids["Jaguares"] })
    await play(g[1].id, 2, 0)
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body.createdGames).toBe(1)
    g = (await anon.get(`/seasons/${x.seasonId}/playoffs`)).body.phases[0].series[0].games
    await play(g[2].id, 0, 1)
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs/advance`)).body).toMatchObject({ done: true, champion: { name: "Jaguares" } })
  })
})

describe("sin liguilla, con descenso", () => {
  it("el campeón es el primero de la tabla y el último desciende a la liga configurada", async () => {
    const lower = (await admin.post("/leagues", { name: "Segunda División", modality: "7v7", category: "varonil" })).body
    const x = await season(["Leones", "Osos", "Pumas"], { slots: 3, playoffs: { qualified: 0 }, promotion: { relegated: 1 } })
    await admin.patch(`/leagues/${x.leagueId}`, { relegatesTo: lower.id })
    expect((await admin.post(`/seasons/${x.seasonId}/playoffs`)).body.error.code).toBe("sin_liguilla")
    await playRegular(x.seasonId, x.ids, ["Osos", "Leones", "Pumas"])
    expect((await anon.get(`/seasons/${x.seasonId}/standings`)).body.rows[2].zone).toBe("descenso")
    const closed = (await admin.post(`/seasons/${x.seasonId}/close`)).body
    expect(closed.champion.name).toBe("Osos")
    expect(closed.relegated.map((t: { name: string }) => t.name)).toEqual(["Pumas"])
    expect(closed.relegatesTo.name).toBe("Segunda División")
  })
})

describe("disciplina manual", () => {
  it("sancionar suspende; levantar libera", async () => {
    const x = await season(["Rayos", "Toros"], { slots: 2, playoffs: { qualified: 0 } })
    const pid = players.get(x.ids["Rayos"]!)![1]!
    const sct = await admin.post("/sanctions", { seasonId: x.seasonId, playerId: pid, games: 2, reason: "Agresión al árbitro" })
    expect(sct.status).toBe(201)
    const status = async () => (await h.db.select({ status: s.rosters.status }).from(s.rosters).where(eq(s.rosters.playerId, pid)))[0]!.status
    expect(await status()).toBe("suspendido")
    expect((await admin.get(`/seasons/${x.seasonId}/sanctions?active=true`)).body[0]).toMatchObject({ player: "Rayos 2", remaining: 2, kind: "manual" })
    expect((await admin.post(`/sanctions/${sct.body.id}/lift`, { reason: "Apelación aceptada" })).status).toBe(204)
    expect(await status()).toBe("activo")
    expect((await admin.post(`/sanctions/${sct.body.id}/lift`, { reason: "Otra vez" })).body.error.code).toBe("sancion_inactiva")
  })
})

describe("pagos", () => {
  let x: Awaited<ReturnType<typeof season>>
  beforeAll(async () => {
    x = await season(["Cobras", "Zorros"], { slots: 2, playoffs: { qualified: 0 } })
  })

  it("inscribir genera el cargo de inscripción; firmar, el arbitraje de ambos", async () => {
    let sum = (await admin.get(`/seasons/${x.seasonId}/payments/summary`)).body
    expect(sum.pending).toBe(2 * 180000)
    await playRegular(x.seasonId, x.ids, ["Cobras", "Zorros"])
    sum = (await admin.get(`/seasons/${x.seasonId}/payments/summary`)).body
    expect(sum.pending).toBe(2 * 180000 + 2 * 25000)
  })

  it("vencido = pendiente con fecha límite pasada; cobrar y cancelar quedan en la bitácora", async () => {
    const list = (await admin.get(`/payments?seasonTeamId=${x.ids["Cobras"]}`)).body
    const insc = list.find((p: { concept: string }) => p.concept === "inscripcion")
    await h.db.update(s.payments).set({ dueDate: "2020-01-01" }).where(eq(s.payments.id, insc.id))
    expect((await admin.get(`/season-teams/${x.ids["Cobras"]}/account`)).body).toMatchObject({ overdue: true, owed: 180000 + 25000 })
    expect((await admin.post(`/payments/${insc.id}/pay`, { method: "transferencia" })).body.status).toBe("pagado")
    expect((await admin.post(`/payments/${insc.id}/pay`, { method: "efectivo" })).body.error.code).toBe("cargo_cerrado")
    const ref = list.find((p: { concept: string }) => p.concept === "arbitraje")
    expect((await admin.post(`/payments/${ref.id}/cancel`, { reason: "Árbitro no se presentó" })).status).toBe(204)
    const sum = (await admin.get(`/seasons/${x.seasonId}/payments/summary`)).body
    expect(sum.teams.find((t: { team: string }) => t.team === "Cobras")).toMatchObject({ owed: 0, paid: 180000, overdue: false })
    const actions = (await admin.get("/audit?entity=payment")).body.items.map((i: { action: string }) => i.action)
    expect(actions).toEqual(expect.arrayContaining(["registro_pago", "cancelo_cargo"]))
  })

  it("cargo manual y permisos: el estado de cuenta solo lo ven el admin y el cuerpo técnico", async () => {
    expect((await admin.post("/payments", { seasonTeamId: x.ids["Zorros"], concept: "multa", description: "Multa por no presentarse", amount: 50000, dueDate: "2027-02-01" })).status).toBe(201)
    const [u] = await h.db.insert(s.users).values({ name: "Ref", email: "ref@x.mx", phone: "8188880000", passwordHash: await hashPassword("clave-segura-1") }).returning()
    await h.db.insert(s.userRoles).values({ userId: u!.id, role: "arbitro" })
    const ref = h.client()
    await ref.post("/auth/login", { identifier: "ref@x.mx", password: "clave-segura-1" })
    expect((await ref.get(`/season-teams/${x.ids["Zorros"]}/account`)).status).toBe(403)
    expect((await anon.get(`/payments`)).status).toBe(401)
  })
})
