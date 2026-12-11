import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema as s } from "@kaibil/db"
import { hashPassword } from "../src/auth/crypto"
import { jpeg, setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let anon: Client
let dt: Client
let dtUserId: string
const ids: Record<string, string> = {} // equipos
const st: Record<string, string> = {} // inscripciones (season_team)
let seasonA: string
let fieldId: string
let phoneSeq = 8170000000

async function userWithPassword(name: string, email: string) {
  const [u] = await h.db.insert(s.users).values({ name, email, phone: String(phoneSeq++), passwordHash: await hashPassword("clave-segura-1") }).returning()
  return u!
}
async function login(email: string) {
  const c = h.client()
  await c.post("/auth/login", { identifier: email, password: "clave-segura-1" })
  return c
}

/** Invitación de jugador completa: el DT invita, el jugador sube su foto y crea su cuenta. */
async function newPlayer(by: Client, teamId: string, name: string, number: number, birthDate: string) {
  const email = `${name.toLowerCase().replace(/\W+/g, ".")}@x.mx`
  const phone = String(phoneSeq++)
  const inv = await by.post("/invites", { name, contact: phone, role: "jugador", teamId, number })
  expect(inv.status).toBe(201)
  const c = h.client()
  const photo = (await c.upload(`/invites/${inv.body.code}/photo`, await jpeg(400, 400))).body
  await c.post(`/invites/${inv.body.code}/accept`, { name, email, phone, password: "clave-segura-1", birthDate, photoId: photo.id, acceptPrivacy: true })
  const me = (await c.get("/auth/me")).body
  return { client: c, playerId: me.playerId as string }
}

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  anon = h.client()
  fieldId = (await admin.get("/venues")).body[0].fields[0].id
  const schedule = { startDate: "2027-01-09", days: [{ weekday: 6, firstTime: "17:00", slotMinutes: 60, slots: 4, fields: [fieldId] }] }
  const la = (await admin.post("/leagues", { name: "Liga A", modality: "7v7", category: "varonil" })).body
  const lb = (await admin.post("/leagues", { name: "Liga B", modality: "7v7", category: "varonil" })).body
  seasonA = (await admin.post("/seasons", { leagueId: la.id, name: "Apertura", config: { roster: { minPlayers: 1, maxPlayers: 3, minAge: 18 } }, schedule })).body.id
  const seasonB = (await admin.post("/seasons", { leagueId: lb.id, name: "Apertura", config: {}, schedule })).body.id
  for (const [key, name, season] of [["tigres", "Tigres FC", seasonA], ["pumas", "Pumas", seasonA], ["leones", "Leones", seasonB]] as const) {
    const res = (await admin.post(`/seasons/${season}/teams`, { team: { name, short: name.slice(0, 3).toUpperCase(), primaryColor: "#ea580c", secondaryColor: "#111827" } })).body
    ids[key] = res.teamId
    st[key] = res.id
  }
  const jorge = await userWithPassword("Jorge Medina", "jorge@x.mx")
  dtUserId = jorge.id
  expect((await admin.req("PUT", `/teams/${ids.tigres}/staff`, { userId: jorge.id, role: "dt" })).status).toBe(204)
  dt = await login("jorge@x.mx")
  expect((await dt.get("/auth/me")).body).toMatchObject({ activeRole: "dt", teamIds: [ids.tigres] })
})
afterAll(async () => {
  await h?.stop()
})

describe("validación del registro", () => {
  let juan: Awaited<ReturnType<typeof newPlayer>>

  it("el jugador invitado queda pendiente; el admin lo ve y lo valida; el jugador recibe el aviso", async () => {
    juan = await newPlayer(dt, ids.tigres!, "Juan Pérez", 9, "1995-03-01")
    const pending = (await admin.get("/rosters/pending")).body
    expect(pending.map((p: { name: string }) => p.name)).toContain("Juan Pérez")
    const row = pending.find((p: { name: string }) => p.name === "Juan Pérez")
    expect((await admin.post(`/rosters/${row.rosterId}/validate`)).body.status).toBe("activo")
    expect((await juan.client.get("/notifications")).body.items[0].title).toBe("Registro validado")
    expect((await admin.post(`/rosters/${row.rosterId}/validate`)).body.error.code).toBe("ya_validado")
  })

  it("rechaza a quien no cumple la edad de la categoría", async () => {
    await newPlayer(dt, ids.tigres!, "Niño Prodigio", 10, "2012-05-05")
    const row = (await admin.get("/rosters/pending")).body.find((p: { name: string }) => p.name === "Niño Prodigio")
    const res = await admin.post(`/rosters/${row.rosterId}/validate`)
    expect(res.body.error.code).toBe("fuera_de_categoria")
    // Se puede quitar aunque esté pendiente
    expect((await dt.del(`/rosters/${row.rosterId}`)).status).toBe(204)
  })

  it("ROADMAP 12.4: el mismo jugador puede estar en otra liga; entra activo porque ya fue validado", async () => {
    const res = await admin.post(`/season-teams/${st.leones}/roster`, { playerId: juan.playerId, number: 19 })
    expect(res.status).toBe(201)
    expect(res.body.status).toBe("activo")
    const profile = (await anon.get(`/players/${juan.playerId}`)).body
    expect(profile.teams.map((t: { team: string }) => t.team).sort()).toEqual(["Leones", "Tigres FC"])
    expect(profile.birthDate).toBeUndefined()
    expect(profile.stats).toHaveLength(2)
    expect(profile.stats[0]).toMatchObject({ pj: 0, goals: 0, last: [] })
    expect((await juan.client.get(`/players/${juan.playerId}`)).body.birthDate).toBe("1995-03-01")
  })

  it("ROADMAP 5.1: no en dos equipos de la misma liga, con el mensaje del ROADMAP", async () => {
    const res = await admin.post(`/season-teams/${st.pumas}/roster`, { playerId: juan.playerId, number: 7 })
    expect(res.status).toBe(409)
    expect(res.body.error.message).toBe("Juan Pérez ya está inscrito en Tigres FC en esta liga.")
  })

  it("el DT solo administra su equipo", async () => {
    expect((await dt.post(`/season-teams/${st.pumas}/roster`, { playerId: juan.playerId, number: 7 })).status).toBe(403)
    expect((await dt.patch(`/teams/${ids.pumas}`, { name: "Pumas Hackeados" })).status).toBe(403)
    expect((await dt.patch(`/teams/${ids.tigres}`, { primaryColor: "#000000" })).body.primaryColor).toBe("#000000")
  })
})

describe("plantel", () => {
  it("un solo capitán; el DT marca lesionados pero no libera pendientes", async () => {
    const roster = (await dt.get(`/season-teams/${st.tigres}/roster`)).body
    const juan = roster.find((r: { name: string }) => r.name === "Juan Pérez")
    const otro = await newPlayer(dt, ids.tigres!, "Pedro López", 4, "1990-01-01")
    const pedro = (await dt.get(`/season-teams/${st.tigres}/roster`)).body.find((r: { playerId: string }) => r.playerId === otro.playerId)
    await dt.patch(`/rosters/${juan.id}`, { captain: true })
    await dt.patch(`/rosters/${pedro.id}`, { captain: true })
    const after = (await dt.get(`/season-teams/${st.tigres}/roster`)).body
    expect(after.filter((r: { captain: boolean }) => r.captain).map((r: { name: string }) => r.name)).toEqual(["Pedro López"])
    expect((await dt.patch(`/rosters/${pedro.id}`, { status: "lesionado" })).body.error.code).toBe("estado_bloqueado")
    expect((await dt.patch(`/rosters/${juan.id}`, { status: "lesionado" })).body.status).toBe("lesionado")
    await dt.patch(`/rosters/${juan.id}`, { status: "activo" })
  })

  it("respeta el máximo de jugadores", async () => {
    const extra = []
    for (const n of ["Externo Uno", "Externo Dos"]) {
      const u = await userWithPassword(n, `${n.replace(" ", ".").toLowerCase()}@x.mx`)
      const [p] = await h.db.insert(s.players).values({ name: n, userId: u.id }).returning()
      extra.push(p!)
    }
    expect((await admin.post(`/season-teams/${st.tigres}/roster`, { playerId: extra[0]!.id, number: 30 })).status).toBe(201)
    expect((await admin.post(`/season-teams/${st.tigres}/roster`, { playerId: extra[1]!.id, number: 31 })).body.error.code).toBe("plantel_lleno")
  })

  it("la fecha de nacimiento y la asistencia solo las ve el cuerpo técnico", async () => {
    const pub = (await anon.get(`/season-teams/${st.tigres}/roster`)).body[0]
    expect(pub.birthDate).toBeUndefined()
    expect(pub.attended).toBeUndefined()
    const own = (await dt.get(`/season-teams/${st.tigres}/roster`)).body[0]
    expect(own.birthDate).toBeDefined()
    expect(own.attended).toBe(0)
    expect((await anon.get(`/teams/${ids.tigres}`)).body).toMatchObject({ name: "Tigres FC", canManage: false, staff: [expect.objectContaining({ name: "Jorge Medina", role: "dt" })] })
  })
})

describe("transferencias y plazos", () => {
  it("solo el admin transfiere dentro de la misma liga; queda en la bitácora con motivo", async () => {
    const juan = (await dt.get(`/season-teams/${st.tigres}/roster`)).body.find((r: { name: string }) => r.name === "Juan Pérez")
    expect((await dt.post(`/rosters/${juan.id}/transfer`, { toSeasonTeamId: st.pumas, number: 9, reason: "Cambio de equipo" })).status).toBe(403)
    expect((await admin.post(`/rosters/${juan.id}/transfer`, { toSeasonTeamId: st.leones, number: 9, reason: "Otra liga" })).body.error.code).toBe("otra_temporada")
    const res = await admin.post(`/rosters/${juan.id}/transfer`, { toSeasonTeamId: st.pumas, number: 9, reason: "Acuerdo entre equipos" })
    expect(res.status).toBe(201)
    expect(res.body.status).toBe("activo")
    expect((await anon.get(`/season-teams/${st.tigres}/roster`)).body.some((r: { name: string }) => r.name === "Juan Pérez")).toBe(false)
    expect((await anon.get(`/season-teams/${st.pumas}/roster`)).body.some((r: { name: string }) => r.name === "Juan Pérez")).toBe(true)
    expect((await admin.get("/audit?entity=roster")).body.items[0]).toMatchObject({ action: "transfirio_jugador", reason: "Acuerdo entre equipos" })
  })

  it("pasada la fecha límite no hay altas ni bajas", async () => {
    const detail = (await admin.get(`/seasons/${seasonA}`)).body
    await admin.patch(`/seasons/${seasonA}`, { config: { ...detail.config, roster: { ...detail.config.roster, changesUntil: "2020-01-01" } } })
    const pedro = (await dt.get(`/season-teams/${st.tigres}/roster`)).body.find((r: { name: string }) => r.name === "Pedro López")
    expect((await dt.del(`/rosters/${pedro.id}`)).status).toBe(204) // pendiente: se puede quitar
    const players = (await dt.get("/players?q=juan")).body
    expect(players[0].teams).toEqual(expect.arrayContaining(["Pumas", "Leones"]))
    // Filtrado por temporada (sanciones): solo los inscritos en ella
    expect((await dt.get("/players?q=juan&seasonId=01a00000-0000-7000-8000-000000000000")).body).toEqual([])
    expect((await dt.get("/players?q=juan&seasonId=no-es-uuid")).status).toBe(400)
    expect((await dt.post(`/season-teams/${st.tigres}/roster`, { playerId: players[0].id, number: 9 })).body.error.code).toBe("fuera_de_plazo")
    expect((await dt.post("/invites", { name: "Tardío", contact: "8199990000", role: "jugador", teamId: ids.tigres, number: 50 })).body.error.code).toBe("fuera_de_plazo")
  })
})

describe("ficha del jugador y cuerpo técnico", () => {
  it("cada quien edita su ficha; otro no", async () => {
    const p = await newPlayer(admin, ids.leones!, "Carlos Gómez", 11, "1993-07-07")
    expect((await p.client.patch(`/players/${p.playerId}`, { nickname: "El Tanque", foot: "izquierda" })).body.nickname).toBe("El Tanque")
    expect((await dt.patch(`/players/${p.playerId}`, { nickname: "Hackeado" })).status).toBe(403)
    const idDoc = (await p.client.upload("/files?purpose=identificacion", await jpeg())).body
    await p.client.patch(`/players/${p.playerId}`, { idDocumentId: idDoc.id })
    expect((await admin.get(`/players/${p.playerId}`)).body.idDocumentUrl).toBe(idDoc.url)
    expect((await anon.get(`/players/${p.playerId}`)).body.idDocumentUrl).toBeUndefined()
  })

  it("quitar al DT cierra su sesión como DT", async () => {
    expect((await admin.del(`/teams/${ids.tigres}/staff/${dtUserId}`)).status).toBe(204)
    expect((await dt.get("/auth/me")).status).toBe(401)
  })
})
