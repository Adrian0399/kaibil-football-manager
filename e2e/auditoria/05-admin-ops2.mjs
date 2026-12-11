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

await step("Sanción manual a un jugador de la liga y levantarla", async () => {
  await visit(p, "/admin/disciplina")
  await p.getByRole("button", { name: /Nueva sanción|Sancionar|Sanción manual/ }).first().click()
  await p.locator("#sn-q").fill(victim.name)
  await p.waitForTimeout(1200)
  await p.locator("[role=dialog] li button").first().click()
  await p.locator("#sn-games").fill("2")
  await p.locator("#sn-reason").fill("Agresión verbal al árbitro al final del partido")
  await p.getByRole("button", { name: /Aplicar sanción/ }).click()
  const first = await toast()
  await p.waitForTimeout(1000)
  const row = p.locator("li", { hasText: victim.name }).first()
  await row.getByRole("button", { name: /Levantar/ }).click()
  await p.waitForTimeout(500)
  const dlg = p.locator("[role=dialog], [role=alertdialog]")
  if (await dlg.count()) {
    const input = dlg.locator("textarea, input").first()
    if (await input.count()) await input.fill("Apelación aceptada por la comisión")
    await dlg.getByRole("button", { name: /Levantar|Confirmar/ }).last().click()
  }
  return `${first} / ${await toast()}`
})

await step("Busca en la bitácora la sanción", async () => {
  await visit(p, "/admin/bitacora")
  await p.getByLabel("Buscar en la bitácora").fill(victim.name.split(" ")[0])
  await p.waitForTimeout(1500)
  const t = await p.locator("main").innerText()
  if (!/sanci/i.test(t)) throw new Error("no aparece la sanción en la bitácora")
  return "aparece con el nombre del jugador"
})

await step("Cobra un adeudo en efectivo desde el estado de cuenta", async () => {
  await visit(p, "/admin/pagos")
  await p.locator("main li button, main ul button").filter({ hasText: /\$/ }).first().click()
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: "Cobrar", exact: true }).first().click()
  await p.getByRole("button", { name: "Efectivo", exact: true }).click()
  await p.getByRole("button", { name: "Confirmar pago" }).click()
  return await toast()
})

await step("Agrega un cargo nuevo (multa)", async () => {
  await p.getByRole("button", { name: /Nuevo cargo/ }).click()
  await p.getByLabel("Concepto").fill("Multa por llegar sin uniforme completo")
  await p.getByLabel("Monto en pesos").fill("150")
  await p.getByRole("button", { name: "Agregar", exact: true }).click()
  return await toast()
})

const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const all = (await api(`/matches?from=2026-12-12&to=2026-12-12`)).body.filter((m) => m.status === "programado")
const target = all.find((m) => m.league === "Liga sábado 1ra fuerza")
const busy = all.find((m) => m.id !== target.id && m.field === target.field && m.time !== target.time)
await b.close()
