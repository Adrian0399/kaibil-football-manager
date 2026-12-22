// Arnés de evidencia: navegador real (Chrome), una captura por paso y un registro JSON por rol.
// Cada rol escribe salida/<rol>/evidencia.json y sus capturas; reporte.mjs arma el HTML y el PDF.
import { chromium } from "playwright-core"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"

export const WEB = process.env.WEB_URL ?? "http://localhost:3000"
export const OUT = process.env.EVIDENCIA_OUT ?? new URL("./salida", import.meta.url).pathname
/** Log de la API: en desarrollo los códigos de WhatsApp y recuperación solo se escriben ahí. */
export const API_LOG = process.env.API_LOG ?? `${OUT}/api.log`
export const PASSWORD = "demo1234"
export const HOY = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
mkdirSync(OUT, { recursive: true })

export const ESCRITORIO = { width: 1280, height: 900 }
export const CELULAR = { width: 390, height: 844, mobile: true }

export async function browser() {
  return chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" })
}

/** Página con registro de errores de consola, excepciones y respuestas >= 400 de la API. */
export async function pagina(b, { width = 1280, height = 900, mobile = false, dark = false } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, locale: "es-MX", timezoneId: "America/Monterrey", colorScheme: dark ? "dark" : "light" })
  const p = await ctx.newPage()
  p.errores = []
  p.on("console", (m) => {
    if (m.type() !== "error") return
    const t = m.text()
    if (t.includes("401") || t.includes("Failed to load resource")) return
    p.errores.push(`consola: ${t.slice(0, 200)}`)
  })
  p.on("pageerror", (e) => p.errores.push(`excepción: ${String(e).slice(0, 200)}`))
  p.on("response", (r) => {
    const u = r.url()
    if (r.status() >= 400 && !(r.status() === 401 && /auth\/(me|refresh)/.test(u))) p.errores.push(`${r.status()} ${r.request().method()} ${u.replace(WEB, "")}`)
  })
  p.on("dialog", (d) => d.accept())
  return p
}

export async function login(p, email, password = PASSWORD, intento = 1) {
  await p.goto(`${WEB}/login`, { waitUntil: "networkidle" })
  await p.locator("#login-id").fill(email)
  await p.locator("#login-pass").fill(password)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 15000 }).catch(() => {}), p.locator("form button[type=submit]").first().click()])
  await p.waitForLoadState("networkidle")
  if (p.url().includes("/login")) {
    // Límite de intentos por minuto: se espera la ventana y se reintenta una vez
    if (intento === 1 && /Demasiados|intenta de nuevo/i.test(await p.locator("body").innerText())) {
      p.errores?.splice(0)
      await esperar(61_000)
      return login(p, email, password, 2)
    }
    throw new Error(`no pudo entrar ${email}`)
  }
}

export async function ir(p, path) {
  const res = await p.goto(`${WEB}${path}`, { waitUntil: "networkidle", timeout: 45000 })
  if ((res?.status() ?? 0) >= 400) throw new Error(`HTTP ${res.status()} en ${path}`)
  await p.waitForTimeout(250)
  return (await p.locator("body").innerText()).replace(/\s+/g, " ")
}

export async function texto(p, sel = "body") {
  return (await p.locator(sel).first().innerText()).replace(/\s+/g, " ")
}

/** Último aviso (toast) visible. */
export async function aviso(p, timeout = 6000) {
  // Solo los avisos que aparecieron en este paso (paso() marca los anteriores con data-visto)
  return (await p.locator("[data-sonner-toast]:not([data-visto])").last().innerText({ timeout }).catch(() => "")).replace(/\s+/g, " ").trim()
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

/** Desborde horizontal en píxeles (página más ancha que la ventana). */
export async function desborde(p) {
  // clientWidth y no innerWidth: con emulación de celular, Chrome agranda innerWidth al ancho del contenido y oculta el desborde
  return p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

export function verificar(cond, msg) {
  if (!cond) throw new Error(msg)
}

// ---------------------------------------------------------------- API directa (preparar datos y comprobar)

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
  let r = await api("/auth/login", { method: "POST", body: { identifier: email, password } })
  // Límite de 10 intentos por minuto por IP: si los scripts lo alcanzan, se espera la ventana
  if (r.status === 429) {
    await esperar(61_000)
    r = await api("/auth/login", { method: "POST", body: { identifier: email, password } })
  }
  if (r.status >= 300) throw new Error(`apiLogin ${email}: ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`)
  return r.cookies.map((c) => c.split(";")[0]).join("; ")
}

/** Último código de 6 dígitos que la API escribió en su log para un destinatario. */
export function ultimoCodigo(destino) {
  const lines = readFileSync(API_LOG, "utf8").split("\n").filter((l) => l.includes(`→ ${destino}:`))
  return lines.at(-1)?.match(/\b(\d{6})\b/)?.[1]
}

// ---------------------------------------------------------------- registro de evidencia

const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 50)

class Abortar extends Error {}

/** En capturas de página completa: sin el indicador de desarrollo de Next y con la barra inferior del celular al final, no encima del contenido. */
const ESTILO_CAPTURA = "nextjs-portal{display:none!important} nav[aria-label='Principal móvil']{position:static!important}"

/**
 * Evidencia de un rol. Uso:
 *   const ev = evidencia("arbitro", { titulo: "Árbitro", cuenta: "...", dispositivo: "Celular (390 px)" })
 *   await ev.flujo("Pase de lista", p, async (paso) => { await paso("Abre la cédula", async () => {...}) })
 * Cada paso corre la acción, revisa errores de consola y de la API y guarda una captura de pantalla completa.
 * Si un paso falla, el resto del flujo se marca como no ejecutado.
 */
export function evidencia(id, meta, { anexar = false } = {}) {
  const dir = `${OUT}/${id}`
  // anexar: un segundo script agrega flujos al documento del mismo rol
  const previo = anexar && existsSync(`${dir}/evidencia.json`) ? JSON.parse(readFileSync(`${dir}/evidencia.json`, "utf8")) : null
  if (!previo) {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
  }
  const doc = previo ? { ...previo, cuenta: meta.cuenta ? `${previo.cuenta}; ${meta.cuenta}` : previo.cuenta } : { id, ...meta, inicio: new Date().toISOString(), flujos: [] }
  const guardar = () => writeFileSync(`${dir}/evidencia.json`, JSON.stringify(doc, null, 2))
  guardar()

  async function flujo(nombre, p, fn, { descripcion = "" } = {}) {
    const f = { nombre, descripcion, pasos: [] }
    doc.flujos.push(f)
    const nf = doc.flujos.length
    let pagina = p
    p?.errores?.splice(0)
    /** Cambia la página que se captura (otra persona, otro contexto). */
    const usar = (otra) => {
      pagina = otra
      otra.errores?.splice(0)
    }
    const paso = async (titulo, accion = async () => {}, { esperados = [], captura = true, completa = true, continuar = false } = {}) => {
      const n = f.pasos.length + 1
      const img = `${String(nf).padStart(2, "0")}-${String(n).padStart(2, "0")}-${slug(titulo)}.jpg`
      const r = { n, titulo, estado: "ok", detalle: "", errores: [], img: null, url: "" }
      f.pasos.push(r)
      let valor
      await pagina.evaluate(() => document.querySelectorAll("[data-sonner-toast]").forEach((t) => t.setAttribute("data-visto", ""))).catch(() => {})
      try {
        valor = await accion()
        if (typeof valor === "string") r.detalle = valor
        await pagina.waitForTimeout(350)
      } catch (e) {
        r.estado = "falla"
        r.detalle = String(e?.message ?? e).split("\n")[0].slice(0, 300)
      }
      const errs = (pagina.errores?.splice(0) ?? []).filter((x) => !esperados.some((code) => x.startsWith(`${code} `)))
      if (errs.length) {
        r.errores = errs
        if (r.estado === "ok") r.estado = "falla"
      }
      r.url = pagina.url().replace(WEB, "") || "/"
      if (captura || r.estado !== "ok") {
        // Con un panel o diálogo abierto, la captura completa lo corta: se captura la pantalla visible
        if (completa && (await pagina.locator("[role=dialog]:visible, [role=alertdialog]:visible").count().catch(() => 0))) completa = false
        if (completa) await pagina.evaluate(() => window.scrollTo(0, 0)).catch(() => {})
        await pagina.screenshot({ path: `${dir}/${img}`, fullPage: completa, type: "jpeg", quality: 72, style: completa ? ESTILO_CAPTURA : "nextjs-portal{display:none!important}" }).then(() => (r.img = img)).catch(() => {})
      }
      const icon = r.estado === "ok" ? "OK " : "XX "
      console.log(`${icon}[${meta.titulo}] ${nombre} › ${titulo}${r.detalle ? ` — ${r.detalle}` : ""}${errs.length ? ` (${errs.join("; ")})` : ""}`)
      guardar()
      if (r.estado === "falla" && !continuar) throw new Abortar()
      return valor
    }
    try {
      await fn(paso, usar)
    } catch (e) {
      if (!(e instanceof Abortar)) {
        f.pasos.push({ n: f.pasos.length + 1, titulo: "Error del script de prueba", estado: "falla", detalle: String(e?.message ?? e).split("\n")[0].slice(0, 300), errores: [], img: null, url: "" })
        console.log(`XX [${meta.titulo}] ${nombre} › ${String(e).split("\n")[0]}`)
      }
      f.incompleto = true
      await pagina?.keyboard?.press("Escape").catch(() => {})
    }
    guardar()
  }

  /** Comprobación sin pantalla (p. ej. la API rechaza algo). Queda como paso sin captura. */
  function nota(nombre, estado, detalle) {
    doc.flujos.push({ nombre, descripcion: "", pasos: [{ n: 1, titulo: nombre, estado, detalle, errores: [], img: null, url: "" }] })
    console.log(`${estado === "ok" ? "OK " : "XX "}[${meta.titulo}] ${nombre} — ${detalle}`)
    guardar()
  }

  function cerrar() {
    doc.fin = new Date().toISOString()
    guardar()
  }

  return { flujo, nota, cerrar, dir }
}

// ---------------------------------------------------------------- evidencia de lo que no tiene pantalla

const escHTML = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

/**
 * Muestra en la página una tarjeta con lo que se comprobó (peticiones, respuestas, mediciones)
 * para que la prueba quede con captura. filas: [[etiqueta, valor, ok?]]
 */
export async function mostrar(p, titulo, filas, nota = "") {
  const rows = filas
    .map(([k, v, ok]) => `<tr><td>${escHTML(k)}</td><td><code>${escHTML(v)}</code></td><td>${ok === undefined ? "" : ok ? '<b style="color:#047857">✔</b>' : '<b style="color:#b91c1c">✘</b>'}</td></tr>`)
    .join("")
  await p.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
body{font:14px/1.45 -apple-system,"Segoe UI",Roboto,sans-serif;margin:0;padding:28px;background:#f8fafc;color:#111827}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:20px 22px;max-width:1100px}
h1{font-size:20px;margin:0 0 4px}.tag{display:inline-block;background:#d7182a;color:#fff;font-weight:700;border-radius:6px;padding:1px 8px;font-size:12px;margin-bottom:10px}
table{border-collapse:collapse;width:100%;margin-top:12px}td{border-top:1px solid #e5e7eb;padding:7px 8px;vertical-align:top}td:first-child{color:#374151;width:34%}
code{font:12.5px ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all}p{color:#6b7280;margin:6px 0 0}
</style></head><body><div class="card"><span class="tag">KaibilFootball · prueba sin pantalla</span><h1>${escHTML(titulo)}</h1>${nota ? `<p>${escHTML(nota)}</p>` : ""}<table>${rows}</table></div></body></html>`)
}

// ---------------------------------------------------------------- preparación de datos por API

/** Juega un partido por la API (captura rápida y firma) con jugadores elegibles. Para preparar escenarios. */
export async function jugarPorAPI(cookie, matchId, hg, ag, pens) {
  const m = (await api(`/matches/${matchId}`, { cookie })).body
  const pick = (side) => (m.eligible?.[side] ?? []).filter((x) => x.eligible).map((x) => x.playerId)
  const [hp, ap] = [pick("home"), pick("away")]
  if ((hg && !hp.length) || (ag && !ap.length)) throw new Error(`sin jugadores elegibles en ${m.id}`)
  const ev = (n, team, ids) => Array.from({ length: n }, (_, i) => ({ type: "gol", seasonTeamId: team, playerId: ids[i % ids.length], syncId: crypto.randomUUID() }))
  const q = await api(`/matches/${matchId}/quick-result`, { method: "POST", cookie, body: { events: [...ev(hg, m.homeId, hp), ...ev(ag, m.awayId, ap)], ...(pens ? { homePens: pens[0], awayPens: pens[1] } : {}) } })
  if (q.status >= 300) throw new Error(`quick-result ${q.status}: ${JSON.stringify(q.body).slice(0, 160)}`)
  const sg = await api(`/matches/${matchId}/sign`, { method: "POST", cookie })
  if (sg.status >= 300) throw new Error(`sign ${sg.status}: ${JSON.stringify(sg.body).slice(0, 160)}`)
  return (await api(`/matches/${matchId}`, { cookie })).body
}

/** Foto de prueba (una cara simple) para registros y galerías. */
export async function fotoPrueba(b) {
  const FOTO = `${OUT}/foto-prueba.jpg`
  if (existsSync(FOTO)) return FOTO
  const ph = await (await b.newContext({ viewport: { width: 400, height: 400 } })).newPage()
  await ph.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh;background:linear-gradient(#cbd5e1,#64748b)"><div style="width:220px;height:220px;border-radius:50%;background:#e2b48c;display:grid;place-items:center;font:120px sans-serif">🙂</div></body>`)
  await ph.screenshot({ path: FOTO, type: "jpeg" })
  await ph.context().close()
  return FOTO
}

/** Sube un archivo multipart a la API (p. ej. la foto de una invitación). */
export async function subir(path, file, cookie) {
  const fd = new FormData()
  fd.append("file", new Blob([readFileSync(file)], { type: "image/jpeg" }), "foto.jpg")
  const res = await fetch(`${WEB}/api${path}`, { method: "POST", headers: { origin: WEB, ...(cookie ? { cookie } : {}) }, body: fd })
  return { status: res.status, body: await res.json().catch(() => null) }
}
