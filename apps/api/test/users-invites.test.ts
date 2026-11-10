import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { SeasonConfig } from "@kaibil/contracts"
import { schema as s } from "@kaibil/db"
import { jpeg, setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
})
afterAll(async () => {
  await h?.stop()
})

const codeFrom = (text: string) => text.match(/código ([A-Z0-9]+-\d+)/)![1]!

async function inviteAndAccept(role: "arbitro" | "admin", name: string, email: string, phone: string) {
  const inv = await admin.post("/invites", { name, contact: email, role })
  expect(inv.status).toBe(201)
  const c = h.client()
  const res = await c.post(`/invites/${inv.body.code}/accept`, { name, email, phone, password: "clave-segura-1", acceptPrivacy: true })
  expect(res.status).toBe(201)
  return { client: c, code: inv.body.code as string }
}

describe("invitaciones de staff", () => {
  it("el árbitro invitado recibe el enlace, crea su cuenta y entra con su rol", async () => {
    const { client, code } = await inviteAndAccept("arbitro", "Carlos Ruiz", "carlos@lastkt.mx", "8112223344")
    expect(h.messenger.outbox.some((m) => m.to.email === "carlos@lastkt.mx" && m.text.includes(`/registro?codigo=${code}`))).toBe(true)
    expect((await client.get("/auth/me")).body).toMatchObject({ name: "Carlos Ruiz", roles: ["arbitro"], activeRole: "arbitro" })
  })

  it("la vista previa del código es pública y dice su estado", async () => {
    const inv = await admin.post("/invites", { name: "Miguel Treviño", contact: "8155556666", role: "arbitro" })
    const prev = await h.client().get(`/invites/${inv.body.code.toLowerCase()}`)
    expect(prev.body).toMatchObject({ name: "Miguel Treviño", role: "arbitro", status: "vigente", by: "Adrián Olvera" })
  })

  it("un código no se usa dos veces y uno vencido no sirve", async () => {
    const { code } = await inviteAndAccept("arbitro", "Ana Torres", "ana@lastkt.mx", "8133334444")
    const again = await h.client().post(`/invites/${code}/accept`, { name: "Otra", email: "otra@x.mx", phone: "8100001111", password: "clave-segura-1", acceptPrivacy: true })
    expect(again.status).toBe(409)
    const inv = await admin.post("/invites", { name: "Tarde", contact: "tarde@x.mx", role: "arbitro" })
    await h.db.update(s.invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.invites.code, inv.body.code))
    const late = await h.client().post(`/invites/${inv.body.code}/accept`, { name: "Tarde", email: "tarde@x.mx", phone: "8100002222", password: "clave-segura-1", acceptPrivacy: true })
    expect(late.status).toBe(410)
  })

  it("exige aviso de privacidad y no deja repetir correo", async () => {
    const inv = await admin.post("/invites", { name: "Repetido", contact: "8177778888", role: "arbitro" })
    const noPrivacy = await h.client().post(`/invites/${inv.body.code}/accept`, { name: "Repetido", email: "rep@x.mx", phone: "8177778888", password: "clave-segura-1" })
    expect(noPrivacy.status).toBe(400)
    expect(noPrivacy.body.error.fields.acceptPrivacy).toBeDefined()
    const dup = await h.client().post(`/invites/${inv.body.code}/accept`, { name: "Repetido", email: "CARLOS@lastkt.mx", phone: "8177778888", password: "clave-segura-1", acceptPrivacy: true })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe("correo_en_uso")
  })

  it("no invita a quien ya tiene cuenta", async () => {
    const res = await admin.post("/invites", { name: "Carlos", contact: "carlos@lastkt.mx", role: "arbitro" })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe("ya_tiene_cuenta")
  })

  it("solo admin y DT invitan; sin sesión, 401", async () => {
    expect((await h.client().post("/invites", { name: "X", contact: "x@x.mx", role: "arbitro" })).status).toBe(401)
    const ref = h.client()
    await ref.post("/auth/login", { identifier: "carlos@lastkt.mx", password: "clave-segura-1" })
    expect((await ref.post("/invites", { name: "X Y", contact: "xy@x.mx", role: "arbitro" })).status).toBe(403)
    expect((await ref.get("/users")).status).toBe(403)
  })
})

describe("invitación de jugador (decisión 5: el DT invita, el admin valida)", () => {
  let teamId: string
  let seasonTeamId: string
  let dt: Client

  beforeAll(async () => {
    const [league] = await h.db.insert(s.leagues).values({ name: "Liga Nocturna 7v7", modality: "7v7", category: "varonil" }).returning()
    const [season] = await h.db
      .insert(s.seasons)
      .values({ leagueId: league!.id, name: "Apertura 2027", startDate: "2027-01-09", status: "inscripciones", config: SeasonConfig.parse({ roster: { minPlayers: 1, maxPlayers: 2 } }) })
      .returning()
    const [team] = await h.db.insert(s.teams).values({ name: "Tigres FC", short: "TIG", primaryColor: "#ea580c", secondaryColor: "#111827" }).returning()
    const [st] = await h.db.insert(s.seasonTeams).values({ seasonId: season!.id, teamId: team!.id }).returning()
    teamId = team!.id
    seasonTeamId = st!.id
    // El admin invita al DT
    const inv = await admin.post("/invites", { name: "Jorge Medina", contact: "jorge@lastkt.mx", role: "dt", teamId })
    expect(inv.body.code).toMatch(/^TIG-\d{4}$/)
    dt = h.client()
    await dt.post(`/invites/${inv.body.code}/accept`, { name: "Jorge Medina", email: "jorge@lastkt.mx", phone: "8188889999", password: "clave-segura-1", acceptPrivacy: true })
    expect((await dt.get("/auth/me")).body).toMatchObject({ roles: ["dt"], teamIds: [teamId] })
  })

  it("el DT invita a un jugador: se crea su ficha y alta pendiente con dorsal", async () => {
    const inv = await dt.post("/invites", { name: "Luis Ramírez", contact: "8140001000", role: "jugador", teamId, number: 9, position: "DEL" })
    expect(inv.status).toBe(201)
    const [roster] = await h.db.select().from(s.rosters).where(eq(s.rosters.seasonTeamId, seasonTeamId))
    expect(roster).toMatchObject({ number: 9, status: "pendiente" })

    const c = h.client()
    const data = { name: "Luis Ángel Ramírez", email: "luis@x.mx", phone: "8140001000", password: "clave-segura-1", acceptPrivacy: true }
    const noBirth = await c.post(`/invites/${inv.body.code}/accept`, data)
    expect(noBirth.status).toBe(400)
    const noPhoto = await c.post(`/invites/${inv.body.code}/accept`, { ...data, birthDate: "1999-04-12" })
    expect(noPhoto.body.error.fields.photoId).toBeDefined()
    // Foto antes de tener cuenta: solo con la invitación vigente
    const photo = await c.upload(`/invites/${inv.body.code}/photo`, await jpeg())
    expect(photo.status).toBe(201)
    expect(photo.body.width).toBeLessThanOrEqual(800)
    expect((await c.upload("/invites/TIG-0000/photo", await jpeg())).status).toBe(404)
    await c.post(`/invites/${inv.body.code}/accept`, { ...data, birthDate: "1999-04-12", photoId: photo.body.id })
    const me = (await c.get("/auth/me")).body
    expect(me).toMatchObject({ name: "Luis Ángel Ramírez", roles: ["jugador"], activeRole: "jugador" })
    const [player] = await h.db.select().from(s.players).where(eq(s.players.id, me.playerId))
    expect(player).toMatchObject({ name: "Luis Ángel Ramírez", birthDate: "1999-04-12", photoFileId: photo.body.id })
    // El admin recibe el aviso para validar
    const notes = await admin.get("/notifications")
    expect(notes.body.items.some((n: { title: string }) => n.title === "Registro por validar")).toBe(true)
  })

  it("el DT no puede invitar a otro equipo ni invitar árbitros", async () => {
    const [other] = await h.db.insert(s.teams).values({ name: "Leones", short: "LEO", primaryColor: "#1d4ed8", secondaryColor: "#facc15" }).returning()
    expect((await dt.post("/invites", { name: "Ajeno Uno", contact: "8140002000", role: "jugador", teamId: other!.id, number: 5 })).status).toBe(403)
    expect((await dt.post("/invites", { name: "Árbitro X", contact: "arb@x.mx", role: "arbitro" })).status).toBe(403)
  })

  it("respeta el dorsal único y el cupo máximo del plantel", async () => {
    const dup = await dt.post("/invites", { name: "Repite Nueve", contact: "8140003000", role: "jugador", teamId, number: 9 })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe("dorsal_en_uso")
    expect((await dt.post("/invites", { name: "Segundo", contact: "8140004000", role: "jugador", teamId, number: 10 })).status).toBe(201)
    const full = await dt.post("/invites", { name: "Tercero", contact: "8140005000", role: "jugador", teamId, number: 11 })
    expect(full.status).toBe(409)
    expect(full.body.error.code).toBe("plantel_lleno")
  })

  it("cancelar una invitación de jugador libera su lugar", async () => {
    const list = await admin.get("/invites")
    const pending = list.body.find((i: { name: string }) => i.name === "Segundo")
    expect((await dt.del(`/invites/${pending.code}`)).status).toBe(204)
    expect((await dt.post("/invites", { name: "Tercero", contact: "8140005000", role: "jugador", teamId, number: 11 })).status).toBe(201)
  })
})

describe("usuarios (admin)", () => {
  it("lista con búsqueda y filtro por rol", async () => {
    const all = await admin.get("/users")
    expect(all.body.items.length).toBeGreaterThanOrEqual(4)
    const refs = await admin.get("/users?role=arbitro")
    expect(refs.body.items.every((u: { roles: string[] }) => u.roles.includes("arbitro"))).toBe(true)
    const q = await admin.get("/users?q=jorge")
    expect(q.body.items.map((u: { name: string }) => u.name)).toEqual(["Jorge Medina"])
  })

  it("dar un rol y quitarlo cierra las sesiones que lo usaban", async () => {
    const carlos = (await admin.get("/users?q=carlos")).body.items[0]
    const ref = h.client()
    await ref.post("/auth/login", { identifier: "carlos@lastkt.mx", password: "clave-segura-1" })
    expect((await admin.patch(`/users/${carlos.id}`, { roles: ["arbitro", "asistente"] })).body.roles).toEqual(["arbitro", "asistente"])
    expect((await ref.post("/auth/role", { role: "asistente" })).body.activeRole).toBe("asistente")
    await admin.patch(`/users/${carlos.id}`, { roles: ["arbitro"] })
    expect((await ref.get("/auth/me")).status).toBe(401)
  })

  it("desactivar cierra sus sesiones al instante", async () => {
    const ana = (await admin.get("/users?q=ana")).body.items[0]
    const c = h.client()
    await c.post("/auth/login", { identifier: "ana@lastkt.mx", password: "clave-segura-1" })
    await admin.patch(`/users/${ana.id}`, { active: false })
    expect((await c.get("/auth/me")).status).toBe(401)
    expect((await h.client().post("/auth/login", { identifier: "ana@lastkt.mx", password: "clave-segura-1" })).status).toBe(403)
  })

  it("el admin no se quita su rol ni se desactiva, y siempre queda uno activo", async () => {
    const me = (await admin.get("/auth/me")).body
    expect((await admin.patch(`/users/${me.id}`, { roles: ["arbitro"] })).body.error.code).toBe("no_quitarse_admin")
    expect((await admin.patch(`/users/${me.id}`, { active: false })).body.error.code).toBe("no_desactivarse")
  })

  it("cada quien edita su perfil; el nombre se refleja en su ficha de jugador", async () => {
    const c = h.client()
    await c.post("/auth/login", { identifier: "luis@x.mx", password: "clave-segura-1" })
    const res = await c.patch("/me", { name: "Luis Ramírez Soto", prefs: { whatsapp: true, email: false, push: true } })
    expect(res.body.name).toBe("Luis Ramírez Soto")
    const [player] = await h.db.select().from(s.players).where(eq(s.players.id, res.body.playerId))
    expect(player!.name).toBe("Luis Ramírez Soto")
  })

  it("configuración: solo el admin la cambia y queda en la bitácora", async () => {
    const body = { name: "Las TKT", short: "LT", color: "#1d4ed8", city: "Monterrey", package: "premium", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 200000, arbitraje: 30000, roja: 20000, amarilla: 0 } }
    const dt = h.client()
    await dt.post("/auth/login", { identifier: "jorge@lastkt.mx", password: "clave-segura-1" })
    expect((await dt.patch("/instance", body)).status).toBe(403)
    expect((await admin.patch("/instance", body)).body).toMatchObject({ color: "#1d4ed8", package: "premium" })
    const audit = await admin.get("/audit?entity=instance")
    expect(audit.body.items[0].action).toBe("actualizo_configuracion")
  })

  it("avisos: se marcan como leídos", async () => {
    expect((await admin.get("/notifications")).body.unread).toBeGreaterThan(0)
    await admin.post("/notifications/read")
    expect((await admin.get("/notifications")).body.unread).toBe(0)
  })
})
