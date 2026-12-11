// DT y jugador desde el celular.
import { api, apiLogin, browser, drain, login, page, record, shot, visit, WEB } from "./lib.mjs"

const b = await browser()
let p = await page(b, { width: 390, height: 844, mobile: true })
let A = "DT"
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p)
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `${A}-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
  }
}
const toast = async () => (await p.locator("[data-sonner-toast]").last().innerText({ timeout: 6000 }).catch(() => "")).replace(/\s+/g, " ")
p.on("dialog", (d) => d.accept())

await login(p, "jorge.medina@lastkt.mx")
const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
await step("Inicio del DT: sus 3 equipos, próximo partido, suspendidos", async () => {
  const r = await visit(p, "/inicio")
  await shot(p, "dt-inicio")
  const chips = await p.getByRole("group", { name: "Tus equipos" }).getByRole("button").count()
  if (chips !== 3) throw new Error(`selector con ${chips} equipos`)
  return `${r.ms} ms`
})
const teamId = me.teamIds[0]
await step("Plantel de su equipo", async () => {
  const r = await visit(p, `/equipos/${teamId}?tab=plantel`)
  await shot(p, "dt-plantel")
  return `${r.ms} ms`
})
await step("Estado de cuenta del equipo", async () => {
  const r = await visit(p, `/equipos/${teamId}?tab=pagos`)
  if (!/\$/.test(r.text)) throw new Error("no muestra montos")
  await shot(p, "dt-pagos")
})
await step("Da de baja a un jugador (confirmación)", async () => {
  await visit(p, `/equipos/${teamId}?tab=plantel`)
  const before = await p.getByRole("button", { name: /Dar de baja a/ }).count()
  await p.getByRole("button", { name: /Dar de baja a/ }).last().click()
  await p.waitForTimeout(1500)
  const after = await p.getByRole("button", { name: /Dar de baja a/ }).count()
  if (after >= before) throw new Error("no se dio de baja")
  return await toast()
})
await step("No puede editar un equipo que no dirige (API)", async () => {
  const st = (await api("/leagues")).body.find((l) => l.name === "Liga sábado femenil")
  const season = (await api(`/leagues/${st.id}`)).body
  const sid = (season.currentSeason ?? season.seasons[0]).id
  const foreign = (await api(`/seasons/${sid}`)).body.teams[0].teamId
  const status = await p.evaluate((id) => fetch(`/api/teams/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Hackeado" }) }).then((r) => r.status), foreign)
  if (status !== 403) throw new Error(`respondió ${status}`)
  drain(p)
  return "403"
})
await p.context().close()

// Jugador
A = "Jugador"
p = await page(b, { width: 390, height: 844, mobile: true })
await login(p, "luis.angel@lastkt.mx")
const pm = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
await step("Inicio del jugador: próximos partidos de sus 2 ligas", async () => {
  const r = await visit(p, "/inicio")
  await shot(p, "jug-inicio")
  const ok = ["Piratas San Nicolás", "Vikingos del Norte"].filter((t) => r.text.includes(t))
  if (ok.length < 2) throw new Error(`solo ve ${ok.join(", ") || "ninguno"}`)
})
await step("Su ficha: estadísticas por liga y credencial", async () => {
  const r = await visit(p, `/jugadores/${pm.playerId}`)
  await shot(p, "jug-ficha")
  if (!/gol/i.test(r.text)) throw new Error("no muestra estadísticas")
})
await step("Edita su perfil (apodo, posición, pierna)", async () => {
  await visit(p, "/perfil")
  await p.locator("#pf-nick").fill("El Toro")
  await p.getByRole("button", { name: "Derecha", exact: true }).click().catch(() => {})
  await p.getByRole("button", { name: "Guardar cambios" }).first().click()
  return await toast()
})
await step("Preferencias de aviso (WhatsApp, correo, push)", async () => {
  const sw = p.locator("[id^=pref-]").first()
  await sw.click()
  await p.waitForTimeout(800)
  await sw.click()
  return await toast()
})
await step("Notificaciones: lista y marcar como leídas", async () => {
  const r = await visit(p, "/notificaciones")
  await shot(p, "jug-notificaciones")
  const mark = p.getByRole("button", { name: /Marcar.*leídas|Marcar todo/ })
  if (await mark.count()) await mark.first().click()
  return r.text.match(/Resultado final|suspendido|Cambio de horario|Partido programado/g)?.slice(0, 3).join(", ") ?? "sin avisos"
})
await b.close()
