import { afterAll, beforeAll, describe, expect, it } from "vitest"
import sharp from "sharp"
import { SeasonConfig } from "@kaibil/contracts"
import { schema as s } from "@kaibil/db"
import { jpeg, setupInstance, startHarness, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let anon: Client
let venueId: string
let field1: string

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  anon = h.client()
  venueId = (await admin.get("/venues")).body[0].id
})
afterAll(async () => {
  await h?.stop()
})

describe("sedes", () => {
  it("el primer arranque dejó la sede con 4 canchas, visible sin cuenta, con enlace al mapa", async () => {
    const list = (await anon.get("/venues")).body
    expect(list).toHaveLength(1)
    expect(list[0].fields.map((f: { name: string }) => f.name)).toEqual(["Cancha 1", "Cancha 2", "Cancha 3", "Cancha 4"])
    expect(list[0].mapsUrl).toContain("google.com/maps")
    field1 = list[0].fields[0].id
  })

  it("alta con ubicación; nombre repetido y coordenadas imposibles se rechazan", async () => {
    const res = await admin.post("/venues", { name: "Unidad Deportiva Norte", address: "Calle Río Bravo s/n, San Nicolás", lat: 25.7441, lng: -100.3022, services: ["estacionamiento", "baños"], phone: "81 1234 5678" })
    expect(res.status).toBe(201)
    expect(res.body.phone).toBe("8112345678")
    expect((await admin.post("/venues", { name: "Unidad Deportiva Norte", address: "Otra dirección 123" })).body.error.code).toBe("sede_repetida")
    const bad = await admin.post("/venues", { name: "Lejana", address: "Polo Norte 1", lat: 120 })
    expect(bad.body.error.fields.lat).toBeDefined()
    const detail = (await anon.get(`/venues/${res.body.id}`)).body
    expect(detail.mapsUrl).toContain("25.7441,-100.3022")
  })

  it("una sede inactiva solo la ve el administrador", async () => {
    const v = (await admin.post("/venues", { name: "Cerrada", address: "Calle Cerrada 1" })).body
    await admin.patch(`/venues/${v.id}`, { active: false })
    expect((await anon.get("/venues")).body.some((x: { id: string }) => x.id === v.id)).toBe(false)
    expect((await admin.get("/venues")).body.some((x: { id: string }) => x.id === v.id)).toBe(true)
    expect((await anon.get(`/venues/${v.id}`)).status).toBe(404)
  })

  it("solo el administrador modifica", async () => {
    expect((await anon.post("/venues", { name: "Pirata", address: "Calle Falsa 123" })).status).toBe(401)
    expect((await anon.patch(`/venues/${venueId}`, { name: "Pirata" })).status).toBe(401)
  })
})

describe("canchas", () => {
  it("alta, nombre repetido y modalidad obligatoria", async () => {
    const f = await admin.post(`/venues/${venueId}/fields`, { name: "Cancha 5", surface: "cemento", modalities: ["5v5", "6v6"], lights: true, roofed: true, lengthM: 40, widthM: 20 })
    expect(f.status).toBe(201)
    expect((await admin.post(`/venues/${venueId}/fields`, { name: "Cancha 5", surface: "cemento", modalities: ["5v5"] })).body.error.code).toBe("cancha_repetida")
    expect((await admin.post(`/venues/${venueId}/fields`, { name: "Cancha 6", surface: "cemento", modalities: [] })).status).toBe(400)
    expect((await admin.patch(`/fields/${f.body.id}`, { name: "Cancha 1" })).body.error.code).toBe("cancha_repetida")
    expect((await admin.del(`/fields/${f.body.id}`)).status).toBe(204)
  })
})

describe("archivos", () => {
  it("reduce, convierte a WEBP y borra los metadatos (GPS, modelo del teléfono)", async () => {
    const up = await admin.upload("/files?purpose=sede", await jpeg(3000, 2000))
    expect(up.status).toBe(201)
    expect(up.body).toMatchObject({ width: 1920, height: 1280 })
    const res = await anon.raw(up.body.url)
    expect(res.statusCode).toBe(200)
    expect(res.headers["content-type"]).toBe("image/webp")
    expect(res.headers["cache-control"]).toContain("immutable")
    const meta = await sharp(res.rawPayload).metadata()
    expect(meta.format).toBe("webp")
    expect(meta.exif).toBeUndefined()
  })

  it("rechaza lo que no es imagen aunque diga serlo, y lo que pesa de más", async () => {
    const fake = await admin.upload("/files?purpose=sede", Buffer.from("<script>alert(1)</script>"), "x.jpg", "image/jpeg")
    expect(fake.body.error.code).toBe("imagen_invalida")
    const big = await admin.upload("/files?purpose=sede", Buffer.alloc(9 * 1024 * 1024, 1))
    expect(big.status).toBe(413)
    expect((await admin.upload("/files?purpose=desconocido", await jpeg())).status).toBe(400)
  })

  it("cada tipo de archivo tiene quién lo puede subir", async () => {
    expect((await anon.upload("/files?purpose=foto_usuario", await jpeg())).status).toBe(401)
    const [u] = await h.db.insert(s.users).values({ name: "Árbitro", email: "arb@x.mx", phone: "8150000000", passwordHash: "x" }).returning()
    await h.db.insert(s.userRoles).values({ userId: u!.id, role: "arbitro" })
    const ref = h.client()
    await ref.post("/auth/otp", { phone: "8150000000" })
    await ref.post("/auth/otp/verify", { phone: "8150000000", code: h.messenger.lastCode("8150000000") })
    expect((await ref.upload("/files?purpose=sede", await jpeg())).status).toBe(403)
    expect((await ref.upload("/files?purpose=foto_usuario", await jpeg())).status).toBe(201)

    // La identificación es privada: solo quien la subió y el administrador
    const id = await ref.upload("/files?purpose=identificacion", await jpeg())
    expect((await ref.raw(id.body.url)).statusCode).toBe(200)
    expect((await admin.raw(id.body.url)).statusCode).toBe(200)
    const other = await anon.raw(id.body.url)
    expect(other.statusCode).toBe(404)
    expect((await ref.raw(id.body.url)).headers["cache-control"]).toBe("private, no-store")
  })

  it("galería de la sede: agregar, ordenar (la primera es portada) y quitar", async () => {
    const a = (await admin.upload("/files?purpose=sede", await jpeg())).body
    const b = (await admin.upload("/files?purpose=sede", await jpeg())).body
    const wrong = (await admin.upload("/files?purpose=foto_usuario", await jpeg())).body
    expect((await admin.post(`/venues/${venueId}/photos`, { fileId: a.id })).status).toBe(204)
    expect((await admin.post(`/venues/${venueId}/photos`, { fileId: b.id })).status).toBe(204)
    expect((await admin.post(`/venues/${venueId}/photos`, { fileId: wrong.id })).body.error.code).toBe("archivo_invalido")
    expect((await anon.get(`/venues/${venueId}`)).body.photos).toEqual([a.url, b.url])
    expect((await admin.req("PUT", `/venues/${venueId}/photos`, { fileIds: [b.id, a.id] })).status).toBe(204)
    expect((await anon.get(`/venues/${venueId}`)).body.photos).toEqual([b.url, a.url])
    expect((await admin.req("PUT", `/venues/${venueId}/photos`, { fileIds: [b.id] })).body.error.code).toBe("orden_invalido")
    expect((await admin.del(`/venues/${venueId}/photos/${a.id}`)).status).toBe(204)
    expect((await anon.get(`/venues/${venueId}`)).body.photos).toEqual([b.url])
  })

  it("fotos de cancha", async () => {
    const f = (await admin.upload("/files?purpose=cancha", await jpeg())).body
    expect((await admin.post(`/fields/${field1}/photos`, { fileId: f.id })).status).toBe(204)
    const v = (await anon.get(`/venues/${venueId}`)).body
    expect(v.fields[0].photos).toEqual([f.url])
  })
})

describe("bloqueos y ocupación", () => {
  let matchId: string

  beforeAll(async () => {
    // Un partido el sábado 2027-01-09 a las 19:00 hora de Monterrey (01:00 UTC del domingo)
    const [league] = await h.db.insert(s.leagues).values({ name: "Liga Sabatina 7v7", modality: "7v7", category: "varonil", venueId }).returning()
    const [season] = await h.db.insert(s.seasons).values({ leagueId: league!.id, name: "Apertura 2027", startDate: "2027-01-09", status: "en_curso", config: SeasonConfig.parse({}) }).returning()
    const teams = await h.db
      .insert(s.teams)
      .values([
        { name: "Tigres", short: "TIG", primaryColor: "#ea580c", secondaryColor: "#111827" },
        { name: "Leones", short: "LEO", primaryColor: "#1d4ed8", secondaryColor: "#facc15" },
      ])
      .returning()
    const sts = await h.db
      .insert(s.seasonTeams)
      .values(teams.map((t) => ({ seasonId: season!.id, teamId: t.id })))
      .returning()
    const [round] = await h.db.insert(s.rounds).values({ seasonId: season!.id, number: 1 }).returning()
    const [m] = await h.db
      .insert(s.matches)
      .values({ seasonId: season!.id, roundId: round!.id, homeId: sts[0]!.id, awayId: sts[1]!.id, fieldId: field1, startsAt: new Date("2027-01-10T01:00:00Z") })
      .returning()
    matchId = m!.id
  })

  it("la ocupación usa la hora local de la instancia, no UTC", async () => {
    const occ = (await anon.get(`/venues/${venueId}/occupancy?date=2027-01-09`)).body
    expect(occ.matches).toEqual([expect.objectContaining({ id: matchId, fieldId: field1, time: "19:00", league: "Liga Sabatina 7v7" })])
    expect((await anon.get(`/venues/${venueId}/occupancy?date=2027-01-10`)).body.matches).toEqual([])
  })

  it("bloquear un día avisa qué partidos quedan afectados; no se bloquea dos veces", async () => {
    const res = await admin.post(`/fields/${field1}/blocks`, { date: "2027-01-09", reason: "Mantenimiento de iluminación" })
    expect(res.status).toBe(201)
    expect(res.body.affectedMatchIds).toEqual([matchId])
    expect((await admin.post(`/fields/${field1}/blocks`, { date: "2027-01-09", reason: "Otra vez" })).body.error.code).toBe("ya_bloqueada")
    const occ = (await anon.get(`/venues/${venueId}/occupancy?date=2027-01-09`)).body
    expect(occ.blocks).toEqual([expect.objectContaining({ field: "Cancha 1", reason: "Mantenimiento de iluminación" })])
    const blocks = (await anon.get(`/venues/${venueId}/blocks?from=2027-01-01&to=2027-01-31`)).body
    expect(blocks).toHaveLength(1)
    expect((await admin.del(`/blocks/${blocks[0].id}`)).status).toBe(204)
    expect((await anon.get(`/venues/${venueId}/blocks?from=2027-01-01&to=2027-01-31`)).body).toEqual([])
  })

  it("una cancha con historial no se borra y con partidos por jugar no se desactiva", async () => {
    expect((await admin.del(`/fields/${field1}`)).body.error.code).toBe("cancha_con_historial")
    expect((await admin.patch(`/fields/${field1}`, { active: false })).body.error.code).toBe("cancha_con_partidos")
  })

  it("todo queda en la bitácora", async () => {
    const actions = (await admin.get("/audit?limit=100")).body.items.map((i: { action: string }) => i.action)
    expect(actions).toEqual(expect.arrayContaining(["alta_sede", "edito_sede", "alta_cancha", "borro_cancha", "agrego_foto", "quito_foto", "bloqueo_cancha", "quito_bloqueo"]))
  })
})
