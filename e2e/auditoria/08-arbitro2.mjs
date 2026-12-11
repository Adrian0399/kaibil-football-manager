// Árbitro, segunda pasada: deshacer con pausa (lógica vs carrera) y penales en liguilla.
import { api, apiLogin, browser, drain, login, page, record, shot, visit } from "./lib.mjs"

const A = "Árbitro"
const b = await browser()
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const todays = (await api(`/matches?date=${today}`)).body.filter((m) => m.status === "programado")
const adminC = await apiLogin("adrian.olvera@lastkt.mx")
const users = (await api("/users?role=arbitro&limit=100", { cookie: adminC })).body.items
const refEmail = async (m) => {
  const r = (await api(`/matches/${m.id}`, { cookie: adminC })).body.referees.find((x) => x.role === "central")
  return users.find((u) => u.id === r.userId).email
}
const p = await page(b, { width: 390, height: 844, mobile: true })
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p)
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `arb2-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
  }
}
const events = async (id) => (await api(`/matches/${id}`)).body.events

// Deshacer con pausa
const m1 = todays.find((m) => m.phase === "regular")
await login(p, await refEmail(m1))
await visit(p, `/partidos/${m1.id}/arbitro`)
const btns = p.locator("ul button[aria-pressed]:not([disabled])")
for (let i = 0, n = await btns.count(); i < n; i++) await btns.nth(i).click()
await p.getByRole("button", { name: /Iniciar partido/ }).click()
await p.waitForTimeout(1500)
await step("Deshacer (esperando 2 s entre toques) anula el evento correcto", async () => {
  await p.getByRole("button", { name: /^⚽ Gol/ }).first().click()
  await p.locator("button.h-16").first().click()
  await p.waitForTimeout(2000)
  await p.getByRole("button", { name: "Amarilla" }).first().click()
  await p.locator("button.h-16").nth(1).click()
  await p.waitForTimeout(2000)
  await p.getByRole("button", { name: /Deshacer último/ }).click()
  await p.waitForTimeout(1500)
  const ev = await events(m1.id)
  const left = ev.map((e) => e.type).join(", ")
  if (left !== "gol") throw new Error(`quedaron: ${left || "nada"}`)
  return "quedó solo el gol"
})
await step("Deshacer inmediatamente después de registrar (toque rápido)", async () => {
  await p.getByRole("button", { name: "Amarilla" }).first().click()
  await p.locator("button.h-16").nth(2).click()
  await p.getByRole("button", { name: /Deshacer último/ }).click()
  await p.waitForTimeout(2000)
  const ev = await events(m1.id)
  const left = ev.map((e) => e.type).join(", ")
  if (left !== "gol") throw new Error(`anuló el evento equivocado; quedaron: ${left || "nada"}`)
  return "anuló la amarilla"
})

// Penales en liguilla (otro partido de cuartos): captura rápida 2-2 + penales
const po = todays.find((m) => m.phase !== "regular")
if (po) {
  await p.context().clearCookies()
  await login(p, await refEmail(po))
  await step("Liguilla 2-2: pide la tanda de penales antes de firmar", async () => {
    await visit(p, `/partidos/${po.id}/arbitro`)
    await p.getByRole("tab", { name: /Captura rápida/ }).click()
    const roll = p.locator("ul button[aria-pressed]:not([disabled])")
    for (let i = 0, n = await roll.count(); i < n; i++) await roll.nth(i).click()
    const grids = p.locator(".grid.grid-cols-5")
    for (const side of [po.home.name, po.away.name]) for (let i = 0; i < 2; i++) await p.getByRole("button", { name: `Sumar gol a ${side}` }).click()
    for (const g of [0, 1]) for (const n of [0, 1]) await grids.nth(g).locator("button").nth(n).click()
    await p.getByRole("button", { name: /Guardar resultado/ }).click()
    await p.waitForTimeout(1500)
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(1500)
    const t = (await p.locator("[data-sonner-toast]").last().innerText().catch(() => "")).replace(/\s+/g, " ")
    if (!/penales/i.test(t)) throw new Error(`firmó sin penales o sin aviso: "${t}"`)
    drain(p)
    return `bloquea la firma: "${t}"`
  })
  await step("Registra penales 5-4 y firma; avanza el ganador", async () => {
    await p.getByLabel(/^Penales /).first().fill("5")
    await p.getByLabel(/^Penales /).last().fill("4")
    await p.getByRole("button", { name: /Guardar penales/ }).click()
    await p.waitForTimeout(1200)
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(1500)
    const m = (await api(`/matches/${po.id}`)).body
    if (m.status !== "validado" || m.homePens !== 5) throw new Error(`quedó ${m.status} pens ${m.homePens}`)
    await shot(p, "arb2-penales")
    return `2-2 (penales 5-4), validado`
  })
}
await b.close()
