// Acceso: login, código por WhatsApp, recuperar contraseña, registro por invitación, cierre de sesión, protección por rol.
import { readFileSync } from "node:fs"
import { API_LOG, api, apiLogin, browser, drain, login, OUT, page, record, shot, visit, WEB } from "./lib.mjs"

const A = "Acceso"
const LOG = API_LOG
const lastCode = (to) => {
  const lines = readFileSync(LOG, "utf8").split("\n").filter((l) => l.includes(`→ ${to}:`))
  return lines.at(-1)?.match(/\b(\d{6})\b/)?.[1]
}
const b = await browser()
let p = await page(b)

// 1. Contraseña incorrecta
await p.goto(`${WEB}/login`, { waitUntil: "networkidle" })
await p.locator("#login-id").fill("adrian.olvera@lastkt.mx")
await p.locator("#login-pass").fill("equivocada123")
await p.locator("form button[type=submit]").click()
await p.waitForTimeout(1200)
const badText = await p.locator("body").innerText()
record(A, "Contraseña incorrecta muestra error y no entra", p.url().includes("/login") && /incorrect|inválid|no coincide|revisa/i.test(badText) ? "ok" : "falla", (badText.match(/[^\n]*(incorrect|inválid|no coincide|revisa)[^\n]*/i) || [""])[0])
drain(p)

// 2. Login admin y redirección
const okAdmin = await login(p, "adrian.olvera@lastkt.mx")
record(A, "Login de administrador con contraseña", okAdmin ? "ok" : "falla", p.url().replace(WEB, ""))
const adminHome = await visit(p, "/inicio")
record(A, "Panel de inicio del admin", adminHome.errors.length ? "falla" : "ok", adminHome.errors.join("; ") || `${adminHome.ms} ms`)
await shot(p, "acc-admin-inicio")

// 3. Cerrar sesión desde el menú
try {
  await p.getByRole("button", { name: /Adrián|cuenta|menú|perfil/i }).first().click()
  await p.getByRole("menuitem", { name: /Cerrar sesión/i }).click()
  await p.waitForTimeout(1500)
  const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.status))
  record(A, "Cerrar sesión", me === 401 ? "ok" : "falla", `GET /auth/me → ${me}`)
} catch (e) {
  record(A, "Cerrar sesión", "falla", String(e).slice(0, 160))
}
drain(p)

// 4. Código por WhatsApp (en desarrollo el código se lee del log de la API)
await p.goto(`${WEB}/login`, { waitUntil: "networkidle" })
await p.getByText("Código por WhatsApp").click()
await p.locator("#login-id").fill("8180001451")
await p.locator("form button[type=submit]").click()
await p.waitForTimeout(1500)
const otp = lastCode("8180001451")
if (!otp) record(A, "Login con código por WhatsApp", "falla", "no se generó código")
else {
  await p.locator("#login-otp").fill(otp)
  await p.locator("form button[type=submit]").click()
  await p.waitForTimeout(2000)
  record(A, "Login con código por WhatsApp (código leído del log; no se envía de verdad)", !p.url().includes("/login") ? "ok" : "falla", p.url().replace(WEB, ""))
}
await p.context().close()

// 5. Recuperar contraseña (y dejarla como estaba)
p = await page(b)
const who = "ana.lucia@lastkt.mx"
await p.goto(`${WEB}/recuperar`, { waitUntil: "networkidle" })
await p.locator("#rec-id").fill(who)
await p.locator("form button[type=submit]").click()
await p.waitForTimeout(1500)
const rec = lastCode(who)
if (!rec) record(A, "Recuperar contraseña", "falla", "no se generó código")
else {
  await p.locator("#rec-code").fill(rec)
  await p.locator("#rec-p1").fill("NuevaClave2026")
  await p.locator("#rec-p2").fill("NuevaClave2026")
  await p.locator("form button[type=submit]").click()
  await p.waitForTimeout(2000)
  const c = await apiLogin(who, "NuevaClave2026")
  record(A, "Recuperar contraseña con código y entrar con la nueva", c.includes("=") ? "ok" : "falla", (await p.locator("body").innerText()).match(/[^\n]*(contraseña|listo|actualiz)[^\n]*/i)?.[0] ?? "")
  const back = await api("/auth/password/change", { method: "POST", body: { current: "NuevaClave2026", password: "demo1234" }, cookie: c })
  if (back.status >= 300) record(A, "Restaurar contraseña de prueba", "aviso", JSON.stringify(back.body).slice(0, 160))
}
await p.context().close()

// 6. Registro de jugador por invitación del DT (con foto)
const dt = await apiLogin("jorge.medina@lastkt.mx")
const me = (await api("/auth/me", { cookie: dt })).body
const teamId = me.teamIds?.[0]
const inv = await api("/invites", { method: "POST", cookie: dt, body: { name: "Rogelio Fuentes Garza", contact: "8127771234", role: "jugador", teamId, number: 23, position: "DEL" } })
record(A, "DT genera invitación de jugador", inv.status === 201 ? "ok" : "falla", inv.status === 201 ? `código ${inv.body.code}` : JSON.stringify(inv.body).slice(0, 200))
if (inv.status === 201) {
  p = await page(b, { width: 390, height: 844, mobile: true })
  await p.goto(`${WEB}/registro`, { waitUntil: "networkidle" })
  await p.locator("#reg-code").fill(inv.body.code)
  await p.locator("form button[type=submit]").click()
  await p.waitForTimeout(1500)
  await p.locator("input[type=file]").setInputFiles(`${OUT}/pub-celular-Jugador.png`)
  await p.waitForTimeout(2500)
  await p.locator("#reg-name").fill("Rogelio Fuentes Garza")
  await p.locator("#reg-email").fill("rogelio.fuentes@correo.mx")
  await p.locator("#reg-phone").fill("8127771234")
  await p.locator("#reg-pass").fill("Rogelio2026!")
  await p.locator("#reg-birth").fill("1996-04-12")
  await p.getByRole("checkbox").check()
  await p.getByRole("button", { name: "Crear mi cuenta" }).click()
  await p.waitForTimeout(3000)
  const meNew = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
  record(A, "Jugador se registra desde el celular con código y foto", meNew?.playerId ? "ok" : "falla", meNew?.playerId ? `queda pendiente de validar; ruta ${p.url().replace(WEB, "")}` : JSON.stringify(meNew).slice(0, 200) + " " + drain(p).join("; "))
  await shot(p, "acc-registro-final")
  await p.context().close()
}

// 7. Protección por rol
p = await page(b)
const anonPerfil = await visit(p, "/perfil")
record(A, "Sin sesión, /perfil pide entrar", /entrar|inicia sesión|login/i.test(anonPerfil.text) || p.url().includes("/login") ? "ok" : "falla", p.url().replace(WEB, ""))
await login(p, "luis.angel@lastkt.mx")
for (const path of ["/admin", "/admin/usuarios", "/admin/pagos", "/admin/configuracion"]) {
  const r = await visit(p, path)
  const blocked = /no tienes acceso|no tienes permiso|acceso restringido/i.test(r.text) || !p.url().includes(path)
  record(A, `Jugador no entra a ${path}`, blocked ? "ok" : "falla", blocked ? "" : r.text.slice(0, 120))
}
const apiForbidden = await p.evaluate(() => fetch("/api/users").then((r) => r.status))
record(A, "API: jugador no puede listar usuarios", apiForbidden === 403 ? "ok" : "falla", `GET /users → ${apiForbidden}`)
await p.context().close()

// 8. Límite de intentos de login
let last = 0
for (let i = 0; i < 12; i++) last = (await api("/auth/login", { method: "POST", body: { identifier: "nadie@x.mx", password: "malamala1" } })).status
record(A, "Bloqueo tras muchos intentos de login (anti fuerza bruta)", last === 429 ? "ok" : "falla", `intento 12 → ${last}`)
// El bloqueo dura un minuto por IP: se espera para no afectar a los siguientes scripts
await new Promise((r) => setTimeout(r, 65_000))

// 9. Petición desde otro origen (CSRF)
const csrf = await fetch(`${WEB}/api/auth/login`, { method: "POST", headers: { origin: "https://sitio-malo.example", "content-type": "application/json" }, body: JSON.stringify({ identifier: "x@x.mx", password: "x" }) })
record(A, "Rechaza peticiones de otro origen (CSRF)", csrf.status === 403 ? "ok" : "falla", `→ ${csrf.status}`)
await b.close()
