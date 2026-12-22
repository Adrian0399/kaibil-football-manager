// Otros navegadores: Safari (motor WebKit, iPhone) y Firefox. Pantallas públicas, entrada y flujo del jugador.
// Requiere: npx playwright-core install webkit firefox
import { firefox, webkit } from "playwright-core"
import { api, desborde, evidencia, HOY, ir, login, verificar, WEB } from "./lib.mjs"

const ev = evidencia("navegadores", { titulo: "Otros navegadores", cuenta: "Sin sesión y luis.angel@lastkt.mx (jugador)", dispositivo: "Safari/WebKit como iPhone 14 (390 px) y Firefox de escritorio (1280 px)" })
const leagues = (await api("/leagues")).body
const mid = leagues.find((l) => l.name === "Liga domingo 2da fuerza")
const playoff = leagues.find((l) => l.name === "Liga domingo 1ra fuerza")
const played = (await api(`/matches?from=${HOY.slice(0, 8)}01&to=${HOY}&status=validado`)).body.at(-1)

const motores = [
  ["Safari (WebKit) en iPhone", webkit, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" }],
  ["Firefox de escritorio", firefox, { viewport: { width: 1280, height: 900 } }],
]
for (const [nombre, motor, opts] of motores) {
  let b
  try {
    b = await motor.launch()
  } catch (e) {
    ev.nota(`${nombre}: no se pudo abrir`, "falla", `${String(e).split("\n")[0]}. Instala con: npx playwright-core install webkit firefox`)
    continue
  }
  const ctx = await b.newContext({ ...opts, locale: "es-MX", timezoneId: "America/Monterrey" })
  const p = await ctx.newPage()
  p.errores = []
  p.on("pageerror", (e) => p.errores.push(`excepción: ${String(e).slice(0, 200)}`))
  p.on("console", (m) => m.type() === "error" && !/401|Failed to load resource/.test(m.text()) && p.errores.push(`consola: ${m.text().slice(0, 200)}`))
  p.on("dialog", (d) => d.accept())
  p.on("response", (r) => r.status() >= 400 && !(r.status() === 401 && /auth\/(me|refresh)/.test(r.url())) && p.errores.push(`${r.status()} ${r.request().method()} ${r.url().replace(WEB, "")}`))
  const sinDesborde = async () => {
    const ov = await desborde(p)
    verificar(ov <= 2, `desborde horizontal de ${ov}px`)
  }
  await ev.flujo(nombre, p, async (paso) => {
    await paso("Portada", async () => (await ir(p, "/"), await sinDesborde()))
    await paso(`Liga: tabla (${mid.name})`, async () => (await ir(p, `/ligas/${mid.id}?tab=tabla`), await sinDesborde()))
    await paso("Liga: cuadro de liguilla", async () => (await ir(p, `/ligas/${playoff.id}?tab=liguilla`), await sinDesborde()))
    await paso("Partido con cédula", async () => (await ir(p, `/partidos/${played.id}`), await sinDesborde()))
    await paso("Calendario", async () => (await ir(p, "/calendario"), await sinDesborde()))
    await paso("Entra el jugador", () => login(p, "luis.angel@lastkt.mx"))
    await paso("Inicio del jugador", async () => (await ir(p, "/inicio"), await sinDesborde()))
    await paso("Perfil", async () => (await ir(p, "/perfil"), await sinDesborde()))
    await paso("Cierra sesión", async () => {
      await p.getByRole("button", { name: /Cerrar sesión/ }).click()
      await p.waitForTimeout(1500)
      verificar((await p.evaluate(() => fetch("/api/auth/me").then((r) => r.status))) === 401, "la sesión sigue abierta")
    }, { esperados: [401] })
  })
  await b.close()
}
ev.cerrar()
