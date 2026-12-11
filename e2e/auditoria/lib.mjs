// Arnés de auditoría: navegador real (Chrome), registro de errores por paso y capturas.
import { chromium } from "playwright-core"
import { mkdirSync, appendFileSync } from "node:fs"

export const WEB = process.env.WEB_URL ?? "http://localhost:3000"
/** Log de la API: en desarrollo los códigos de WhatsApp y recuperación se escriben ahí. */
export const API_LOG = process.env.API_LOG ?? new URL("./salida/api.log", import.meta.url).pathname
/** Capturas y results.jsonl. */
export const OUT = process.env.AUDIT_OUT ?? new URL("./salida", import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
export const PASSWORD = "demo1234"

/** Resultados: [{ area, check, status: ok|falla|aviso, detail }] en results.jsonl */
export function record(area, check, status, detail = "") {
  appendFileSync(`${OUT}/results.jsonl`, JSON.stringify({ area, check, status, detail }) + "\n")
  const icon = status === "ok" ? "OK " : status === "aviso" ? "AV " : "XX "
  console.log(`${icon}[${area}] ${check}${detail ? ` — ${detail}` : ""}`)
}

export async function browser() {
  return chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" })
}

/** Página con captura de errores de consola y respuestas >= 400 (salvo 401 de sesión anónima). */
export async function page(b, { width = 1280, height = 900, mobile = false } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale: "es-MX", timezoneId: "America/Monterrey" })
  const p = await ctx.newPage()
  p.errors = []
  p.on("console", (m) => {
    if (m.type() !== "error") return
    const t = m.text()
    if (t.includes("401") || t.includes("Failed to load resource")) return
    p.errors.push(`consola: ${t.slice(0, 200)}`)
  })
  p.on("pageerror", (e) => p.errors.push(`excepción: ${String(e).slice(0, 200)}`))
  p.on("response", (r) => {
    const u = r.url()
    if (r.status() >= 400 && !(r.status() === 401 && /auth\/(me|refresh)/.test(u))) p.errors.push(`${r.status()} ${r.request().method()} ${u.replace(WEB, "")}`)
  })
  return p
}

/** Toma y limpia los errores acumulados. */
export function drain(p) {
  const e = p.errors.splice(0)
  return e
}

export async function login(p, email, password = PASSWORD) {
  await p.goto(`${WEB}/login`, { waitUntil: "networkidle" })
  await p.locator("#login-id").fill(email)
  await p.locator("#login-pass").fill(password)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), p.locator("form button[type=submit]").first().click()])
  await p.waitForLoadState("networkidle")
  return !p.url().includes("/login")
}

export async function shot(p, name) {
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
}

/** Abre una ruta, espera la red, devuelve el texto visible y los errores. */
export async function visit(p, path) {
  const t0 = Date.now()
  const res = await p.goto(`${WEB}${path}`, { waitUntil: "networkidle", timeout: 45000 })
  const ms = Date.now() - t0
  const text = (await p.locator("body").innerText()).replace(/\s+/g, " ")
  return { status: res?.status() ?? 0, ms, text, errors: drain(p) }
}

/** Horizontal overflow (página más ancha que la ventana). */
export async function overflow(p) {
  return p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

export async function api(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(`${WEB}/api${path}`, { method, headers: { origin: WEB, ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    json = text
  }
  return { status: res.status, body: json, cookies: res.headers.getSetCookie() }
}

export async function apiLogin(email, password = PASSWORD) {
  const r = await api("/auth/login", { method: "POST", body: { identifier: email, password } })
  return r.cookies.map((c) => c.split(";")[0]).join("; ")
}
