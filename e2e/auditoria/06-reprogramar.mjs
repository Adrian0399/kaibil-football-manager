// Admin, segunda pasada: sanción, cobro, conflicto al reprogramar, bitácora.
import { api, apiLogin, browser, drain, login, page, record, shot, visit } from "./lib.mjs"

const A = "Admin"
const b = await browser()
const p = await page(b)
await login(p, "adrian.olvera@lastkt.mx")
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p).filter((x) => !x.startsWith("409") && !x.startsWith("400"))
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `adm2-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
    await p.keyboard.press("Escape").catch(() => {})
  }
}
const toast = async () => (await p.locator("[data-sonner-toast]").last().innerText({ timeout: 6000 }).catch(() => "")).replace(/\s+/g, " ")
const cookie = await apiLogin("adrian.olvera@lastkt.mx")

// Jugador de la liga seleccionada por defecto en Disciplina (domingo 1ra fuerza)
const leagues = (await api("/leagues")).body
const dom1 = leagues.find((l) => l.name === "Liga domingo 1ra fuerza")
const season = (await api(`/leagues/${dom1.id}`)).body
const sid = (season.currentSeason ?? season.seasons?.[0]).id
const st = (await api(`/seasons/${sid}`)).body.teams[2]
const victim = (await api(`/season-teams/${st.id}/roster`)).body.find((r) => r.status === "activo")

const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const all = (await api(`/matches?from=2026-12-12&to=2026-12-12`)).body.filter((m) => m.status === "programado")
const target = all.find((m) => m.league === "Liga sábado 1ra fuerza")
const busy = all.find((m) => m.id !== target.id && m.field === target.field && m.time !== target.time)
await p.keyboard.press("Escape").catch(() => {})
await step("Reprograma con motivo y queda 'reprogramado'", async () => {
  await visit(p, `/partidos/${target.id}`)
  await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
  await p.locator("#r-date").fill("2027-01-24")
  await p.locator("#r-time").fill("16:40")
  await p.locator("[role=dialog] [role=combobox]").first().click()
  await p.getByRole("option", { name: new RegExp(`^${target.field}`) }).click()
  await p.locator("#r-reason").fill("Mantenimiento del pasto sintético")
  await p.getByRole("button", { name: "Guardar", exact: true }).click()
  const t = await toast()
  const m = (await api(`/matches/${target.id}`)).body
  if (m.status !== "reprogramado" || m.date !== "2027-01-24") throw new Error(`quedó ${m.status} ${m.date}: ${t}`)
  const notif = (await api("/notifications", { cookie: await apiLogin("jorge.medina@lastkt.mx") })).body
  return `${t}`
})
await b.close()
