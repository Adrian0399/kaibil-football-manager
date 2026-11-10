import { eq } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { schema as s } from "@kaibil/db"
import { ADMIN, setupInstance, startHarness, WEB, type Harness } from "./harness"

let h: Harness
beforeAll(async () => {
  h = await startHarness()
})
afterAll(async () => {
  await h?.stop()
})

describe("primer arranque", () => {
  it("antes de configurar, la instancia lo dice y todo lo demás pide sesión", async () => {
    const c = h.client()
    expect((await c.get("/instance")).body).toEqual({ setupDone: false })
    expect((await c.get("/auth/me")).status).toBe(401)
    expect((await c.get("/health")).body).toEqual({ ok: true })
  })

  it("valida los datos y responde con los campos a corregir", async () => {
    const res = await h.client().post("/instance/setup", { brand: { name: "X", short: "", color: "rojo" }, admin: { ...ADMIN, email: "malo" } })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe("datos_invalidos")
    expect(Object.keys(res.body.error.fields)).toEqual(expect.arrayContaining(["brand.name", "brand.color", "admin.email"]))
  })

  it("crea marca, administrador y sede, y deja la sesión abierta", async () => {
    const c = await setupInstance(h)
    expect(c.cookies.has("kf_at")).toBe(true)
    expect(c.cookies.has("kf_rt")).toBe(true)
    const me = await c.get("/auth/me")
    expect(me.body).toMatchObject({ name: ADMIN.name, email: ADMIN.email, roles: ["admin"], activeRole: "admin" })
    const inst = await c.get("/instance")
    expect(inst.body).toMatchObject({ setupDone: true, name: "Las TKT", short: "LT" })
    expect(inst.body.fees).toBeDefined()
    expect((await h.client().get("/instance")).body.fees).toBeUndefined()
    const fields = await h.db.select().from(s.fields)
    expect(fields).toHaveLength(4)
  })

  it("no se puede configurar dos veces", async () => {
    const res = await h.client().post("/instance/setup", { brand: { name: "Otra liga", short: "OL", color: "#000000" }, admin: { ...ADMIN, email: "otro@x.mx", phone: "8100000000" } })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe("instancia_configurada")
  })
})

describe("login con contraseña", () => {
  it("credenciales incorrectas dan el mismo mensaje exista o no la cuenta", async () => {
    const a = await h.client().post("/auth/login", { identifier: ADMIN.email, password: "mala" })
    const b = await h.client().post("/auth/login", { identifier: "nadie@x.mx", password: "mala" })
    expect(a.status).toBe(401)
    expect(b.status).toBe(401)
    expect(a.body).toEqual(b.body)
  })

  it("entra con correo (sin importar mayúsculas) y con teléfono", async () => {
    const c1 = h.client()
    expect((await c1.post("/auth/login", { identifier: ADMIN.email.toUpperCase(), password: ADMIN.password })).status).toBe(200)
    const c2 = h.client()
    expect((await c2.post("/auth/login", { identifier: "+52 81 8000 1450", password: ADMIN.password })).status).toBe(200)
    expect((await c2.get("/auth/me")).body.email).toBe(ADMIN.email)
  })

  it("bloquea 15 minutos tras 5 intentos fallidos; un código por WhatsApp sí deja entrar", async () => {
    const [u] = await h.db.insert(s.users).values({ name: "Bloqueable", email: "lock@x.mx", phone: "8111111111", passwordHash: "x" }).returning()
    await h.db.insert(s.userRoles).values({ userId: u!.id, role: "arbitro" })
    for (let i = 0; i < 5; i++) await h.client().post("/auth/login", { identifier: "lock@x.mx", password: "mala" })
    const locked = await h.client().post("/auth/login", { identifier: "lock@x.mx", password: "mala" })
    expect(locked.status).toBe(429)
    expect(locked.body.error.code).toBe("cuenta_bloqueada")
    const c = h.client()
    expect((await c.post("/auth/otp", { phone: "8111111111" })).status).toBe(204)
    const code = h.messenger.lastCode("8111111111")!
    expect((await c.post("/auth/otp/verify", { phone: "8111111111", code })).status).toBe(200)
    const [after] = await h.db.select().from(s.users).where(eq(s.users.id, u!.id))
    expect(after!.lockedUntil).toBeNull()
  })

  it("una cuenta desactivada no entra", async () => {
    const [u] = await h.db.insert(s.users).values({ name: "Inactivo", email: "off@x.mx", phone: "8122222222", passwordHash: "x", active: false }).returning()
    await h.db.insert(s.userRoles).values({ userId: u!.id, role: "arbitro" })
    await h.client().post("/auth/otp", { phone: "8122222222" })
    expect(h.messenger.lastCode("8122222222")).toBeUndefined()
  })
})

describe("código por WhatsApp", () => {
  it("responde igual aunque el teléfono no exista y no manda nada", async () => {
    const before = h.messenger.outbox.length
    expect((await h.client().post("/auth/otp", { phone: "8199999999" })).status).toBe(204)
    expect(h.messenger.outbox.length).toBe(before)
  })

  it("un código equivocado 5 veces lo invalida", async () => {
    const c = h.client()
    await c.post("/auth/otp", { phone: ADMIN.phone })
    const code = h.messenger.lastCode(ADMIN.phone)!
    const wrong = code === "000000" ? "111111" : "000000"
    for (let i = 0; i < 5; i++) expect((await c.post("/auth/otp/verify", { phone: ADMIN.phone, code: wrong })).status).toBe(400)
    expect((await c.post("/auth/otp/verify", { phone: ADMIN.phone, code })).status).toBe(400)
  })

  it("no reenvía otro código antes de 60 segundos", async () => {
    const before = h.messenger.outbox.length
    await h.client().post("/auth/otp", { phone: ADMIN.phone })
    expect(h.messenger.outbox.length).toBe(before)
  })
})

describe("sesiones", () => {
  it("refresh rota los tokens; reusar uno viejo cierra todas las sesiones", async () => {
    const c = h.client()
    await c.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    const oldRefresh = c.cookies.get("kf_rt")!
    expect((await c.post("/auth/refresh")).status).toBe(200)
    expect(c.cookies.get("kf_rt")).not.toBe(oldRefresh)
    expect((await c.get("/auth/me")).status).toBe(200)

    const thief = h.client()
    thief.cookies.set("kf_rt", oldRefresh)
    expect((await thief.post("/auth/refresh")).status).toBe(401)
    // La víctima también pierde la sesión: hay que volver a entrar
    expect((await c.get("/auth/me")).status).toBe(401)
    expect((await c.post("/auth/refresh")).status).toBe(401)
  })

  it("cerrar sesión invalida el token de acceso al instante", async () => {
    const c = h.client()
    await c.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    const access = c.cookies.get("kf_at")!
    expect((await c.post("/auth/logout")).status).toBe(204)
    const replay = h.client()
    replay.cookies.set("kf_at", access)
    expect((await replay.get("/auth/me")).status).toBe(401)
  })

  it("rechaza peticiones que modifican datos desde otro origen (CSRF)", async () => {
    const res = await h.client().post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password }, { origin: "https://malicioso.com" })
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe("origen_no_permitido")
    expect((await h.client().post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password }, { origin: WEB })).status).toBe(200)
  })

  it("las cookies son httpOnly y SameSite=Lax", async () => {
    const res = await h.client().post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    for (const c of res.cookies) {
      expect(c.httpOnly).toBe(true)
      expect(c.sameSite).toBe("Lax")
    }
    expect(res.cookies.find((c) => c.name === "kf_rt")!.path).toBe("/auth")
  })
})

describe("contraseña", () => {
  it("recuperar: responde igual exista o no; con el código se cambia y se cierran las sesiones", async () => {
    const open = h.client()
    await open.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    expect((await h.client().post("/auth/password/forgot", { identifier: "nadie@x.mx" })).status).toBe(204)
    expect((await h.client().post("/auth/password/forgot", { identifier: ADMIN.email })).status).toBe(204)
    const code = h.messenger.lastCode(ADMIN.email)!
    expect(code).toMatch(/^\d{6}$/)
    const res = await h.client().post("/auth/password/reset", { identifier: ADMIN.email, code, password: "nueva-clave-2026" })
    expect(res.status).toBe(204)
    expect((await open.get("/auth/me")).status).toBe(401)
    expect((await h.client().post("/auth/login", { identifier: ADMIN.email, password: "nueva-clave-2026" })).status).toBe(200)
    // El mismo código no sirve dos veces
    expect((await h.client().post("/auth/password/reset", { identifier: ADMIN.email, code, password: "otra-clave-2026" })).status).toBe(400)
    ADMIN.password = "nueva-clave-2026"
  })

  it("cambiar: exige la actual y mantiene solo la sesión desde la que se cambió", async () => {
    const a = h.client()
    const b = h.client()
    await a.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    await b.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    expect((await a.post("/auth/password/change", { current: "mala", password: "otra-clave-larga" })).status).toBe(400)
    expect((await a.post("/auth/password/change", { current: ADMIN.password, password: "otra-clave-larga" })).status).toBe(204)
    expect((await a.get("/auth/me")).status).toBe(200)
    expect((await b.get("/auth/me")).status).toBe(401)
    ADMIN.password = "otra-clave-larga"
  })
})

describe("bitácora", () => {
  it("registra las acciones sensibles y solo la ve el administrador", async () => {
    const c = h.client()
    await c.post("/auth/login", { identifier: ADMIN.email, password: ADMIN.password })
    const res = await c.get("/audit?limit=100")
    const actions = res.body.items.map((i: { action: string }) => i.action)
    expect(actions).toEqual(expect.arrayContaining(["configuro_instancia", "bloqueo_por_intentos", "reuso_de_token", "restablecio_contrasena", "cambio_de_contrasena"]))
  })
})
