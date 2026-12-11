// Árbitro: partido en vivo con tiempo real, captura rápida, no presentación y permisos.
import { api, apiLogin, browser, drain, login, page, record, shot, visit, WEB } from "./lib.mjs"

const A = "Árbitro"
const b = await browser()
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const todays = (await api(`/matches?date=${today}`)).body.filter((m) => m.status === "programado")
const adminC = await apiLogin("adrian.olvera@lastkt.mx")
const refOf = async (m) => (await api(`/matches/${m.id}`, { cookie: adminC })).body.referees.find((r) => r.role === "central")
const users = (await api("/users?role=arbitro&limit=100", { cookie: adminC })).body.items
const emailOf = (userId) => users.find((u) => u.id === userId)?.email

const playoffGame = todays.find((m) => m.phase !== "regular")
const regular = todays.filter((m) => m.phase === "regular")
const [liveM, quickM, forfeitM] = [playoffGame ?? regular[3], regular[0], regular[1]]
const liveRef = await refOf(liveM)
const p = await page(b, { width: 390, height: 844, mobile: true })
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p)
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `arb-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
  }
}
const toast = async () => (await p.locator("[data-sonner-toast]").last().innerText({ timeout: 6000 }).catch(() => "")).replace(/\s+/g, " ")

await step(`Entra el árbitro asignado (${liveRef.name}) desde el celular`, async () => {
  if (!(await login(p, emailOf(liveRef.userId)))) throw new Error("no entró")
})
await step("Inicio del árbitro: 'mis partidos de hoy'", async () => {
  const r = await visit(p, "/inicio")
  await shot(p, "arb-inicio")
  if (!r.text.includes(liveM.home.name) && !r.text.includes(liveM.away.name)) throw new Error("no muestra su partido de hoy")
  return `${r.ms} ms`
})

// Pantalla pública abierta en otra "persona" para medir el tiempo real
const fan = await page(b)
await fan.goto(`${WEB}/partidos/${liveM.id}`, { waitUntil: "networkidle" })

await step("Pase de lista: suspendidos bloqueados, mínimo de presentes", async () => {
  await visit(p, `/partidos/${liveM.id}/arbitro`)
  await shot(p, "arb-pase-lista")
  const lists = p.locator("section, div").filter({ has: p.locator("ul button[aria-pressed]") })
  const buttons = p.locator("ul button[aria-pressed]:not([disabled])")
  const n = await buttons.count()
  const blocked = await p.locator("ul button[aria-pressed][disabled]").count()
  // Marca a todos los habilitados (los dos equipos)
  for (let i = 0; i < n; i++) await buttons.nth(i).click()
  return `${n} habilitados, ${blocked} bloqueados (suspendidos o sin validar)`
})
await step("Inicia el partido", async () => {
  await p.getByRole("button", { name: /Iniciar partido/ }).click()
  await p.waitForTimeout(1500)
  const m = (await api(`/matches/${liveM.id}`)).body
  if (m.status !== "en_vivo") throw new Error(`estado ${m.status}`)
})
const goal = async (shortSide) => {
  await p.getByRole("button", { name: new RegExp(`Gol ${shortSide}`) }).click()
  await p.locator("button.h-16").first().click()
  await p.waitForTimeout(900)
}
const home = (await api(`/matches/${liveM.id}`)).body
const homeShort = (await api(`/seasons/${home.seasonId}`)).body.teams.find((t) => t.id === home.homeId).short
const awayShort = (await api(`/seasons/${home.seasonId}`)).body.teams.find((t) => t.id === home.awayId).short
await step("Gol en 2 toques y el público lo ve sin recargar (tiempo real)", async () => {
  const t0 = Date.now()
  await goal(homeShort)
  await fan.waitForFunction(() => /\b1\s*-?\s*0\b|1\n-\n0/.test(document.body.innerText), null, { timeout: 8000 })
  return `marcador 1-0 en la pantalla pública en ${Date.now() - t0} ms`
})
await step("Tarjeta amarilla", async () => {
  await p.getByRole("button", { name: "Amarilla" }).nth(1).click()
  await p.locator("button.h-16").first().click()
  await p.waitForTimeout(300)
})
await step("Deshacer último evento (toque rápido)", async () => {
  await p.getByRole("button", { name: /Deshacer último/ }).click()
  await p.waitForTimeout(2000)
  const types = (await api(`/matches/${liveM.id}`)).body.events.map((e) => e.type).join(", ")
  if (types !== "gol") throw new Error(`quedaron: ${types}`)
  return "anuló la amarilla; queda el gol"
})
await step("Medio tiempo y 2.º tiempo", async () => {
  await p.getByRole("button", { name: /Medio tiempo/ }).click()
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: /Iniciar 2.º tiempo/ }).click()
  await p.waitForTimeout(800)
})
await step("Gol del visitante (empate 1-1)", async () => {
  await goal(awayShort)
})
await step("Terminar partido con confirmación", async () => {
  await p.getByRole("button", { name: /Terminar partido/ }).first().click()
  await p.getByRole("alertdialog").getByRole("button", { name: /Terminar partido/ }).click()
  await p.waitForTimeout(1500)
})
if (liveM.phase !== "regular" && (await api(`/matches/${liveM.id}`)).body.homeGoals === (await api(`/matches/${liveM.id}`)).body.awayGoals) {
  await step("Liguilla empatada: pide y guarda la tanda de penales", async () => {
    await p.getByLabel(/^Penales /).first().fill("4")
    await p.getByLabel(/^Penales /).last().fill("3")
    await p.getByRole("button", { name: /Guardar penales/ }).click()
    return await toast()
  })
}
await step("Observaciones y firma de la cédula", async () => {
  await p.locator("#notes").fill("Partido intenso, sin incidentes. Un jugador atendido por golpe.")
  await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
  await p.waitForTimeout(2000)
  await shot(p, "arb-cedula-firmada")
  const m = (await api(`/matches/${liveM.id}`)).body
  if (m.status !== "validado") throw new Error(`estado ${m.status}`)
  return `${m.homeGoals}-${m.awayGoals}${m.homePens !== null ? ` (penales ${m.homePens}-${m.awayPens})` : ""}, validado`
})
await step("El público ve el resultado final sin recargar", async () => {
  await fan.waitForFunction(() => /Validado|Final/i.test(document.body.innerText), null, { timeout: 8000 })
})
if (liveM.phase !== "regular") {
  const bracket = (await api(`/seasons/${liveM.seasonId}/playoffs`)).body
  const s = bracket.phases.flatMap((x) => x.series).find((x) => x.games.some((g) => g.id === liveM.id))
  record(A, "La serie de liguilla queda con ganador por penales", s?.winner ? "ok" : "falla", s?.winner?.name ?? "sin ganador")
}

// Captura rápida en otro partido
const quickRef = await refOf(quickM)
await p.context().clearCookies()
await login(p, emailOf(quickRef.userId))
await step("Captura rápida al final: 3-2 con goleadores y una amarilla", async () => {
  await visit(p, `/partidos/${quickM.id}/arbitro`)
  await p.getByRole("tab", { name: /Captura rápida/ }).click()
  const roll = p.locator("ul button[aria-pressed]:not([disabled])")
  for (let i = 0, n = await roll.count(); i < n; i++) await roll.nth(i).click()
  const add = (side) => p.getByRole("button", { name: new RegExp(`Sumar gol a ${side}`) })
  const grids = p.locator(".grid.grid-cols-5")
  for (let i = 0; i < 3; i++) await add(quickM.home.name).click()
  for (let i = 0; i < 2; i++) await add(quickM.away.name).click()
  for (const n of [0, 0, 1]) await grids.nth(0).locator("button").nth(n).click()
  for (const n of [2, 3]) await grids.nth(1).locator("button").nth(n).click()
  await p.getByRole("button", { name: "Amarilla" }).click()
  await grids.nth(1).locator("button").nth(4).click()
  await p.getByRole("button", { name: /Guardar resultado/ }).click()
  await p.waitForTimeout(1500)
  await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
  await p.waitForTimeout(1500)
  const m = (await api(`/matches/${quickM.id}`)).body
  if (m.status !== "validado" || m.homeGoals !== 3 || m.awayGoals !== 2) throw new Error(`quedó ${m.status} ${m.homeGoals}-${m.awayGoals}`)
  const attended = m.lineups.filter((l) => l.checkedIn).length
  return `3-2 validado; asistencia registrada: ${attended} jugadores`
})
const qm = (await api(`/matches/${quickM.id}`)).body
record(A, "Captura rápida registra asistencia (cuenta para el mínimo de liguilla)", qm.lineups.some((l) => l.checkedIn) ? "ok" : "falla", qm.lineups.some((l) => l.checkedIn) ? "" : "0 jugadores con pase de lista: en ligas con mínimo de asistencias, quien juegue partidos capturados así puede quedar fuera de la liguilla")

// No presentación
const fRef = await refOf(forfeitM)
await p.context().clearCookies()
await login(p, emailOf(fRef.userId))
await step("No presentación ('No llegó') con marcador de reglamento", async () => {
  await visit(p, `/partidos/${forfeitM.id}/arbitro`)
  await p.getByRole("button", { name: /No llegó/ }).first().click()
  await p.getByRole("alertdialog").getByRole("button", { name: "Registrar" }).click()
  await p.waitForTimeout(1500)
  const m = (await api(`/matches/${forfeitM.id}`)).body
  if (m.status !== "forfeit") throw new Error(`quedó ${m.status}`)
  return `${m.homeGoals}-${m.awayGoals}, ${await toast()}`
})

// Permisos: un árbitro no asignado
const other = users.find((u) => ![liveRef.userId, quickRef.userId, fRef.userId].includes(u.id) && u.email.endsWith("@lastkt.mx"))
const next = todays.find((m) => ![liveM.id, quickM.id, forfeitM.id].includes(m.id))
const nextRef = await refOf(next)
const outsider = users.find((u) => u.id !== nextRef.userId && u.email.endsWith("@lastkt.mx"))
await p.context().clearCookies()
await login(p, outsider.email)
await step("Un árbitro no asignado no puede capturar el partido", async () => {
  const r = await visit(p, `/partidos/${next.id}/arbitro`)
  if (!/Solo el árbitro asignado/i.test(r.text)) throw new Error("dejó entrar")
  drain(p)
  const apiTry = await p.evaluate((id) => fetch(`/api/matches/${id}/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ period: "1T" }) }).then((x) => x.status), next.id)
  if (apiTry !== 403) throw new Error(`la API respondió ${apiTry}`)
  drain(p)
  return "pantalla y API lo rechazan"
})
drain(p)
await b.close()
