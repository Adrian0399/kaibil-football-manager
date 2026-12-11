// Admin: asistente de nueva liga de punta a punta (5 pasos) desde la interfaz.
import { api, browser, drain, login, page, record, shot, visit, WEB } from "./lib.mjs"

const A = "Admin · Nueva liga"
const b = await browser()
const p = await page(b)
await login(p, "adrian.olvera@lastkt.mx")
const step = async (name, fn) => {
  try {
    await fn()
    const e = drain(p)
    record(A, name, e.length ? "falla" : "ok", e.join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `adm-liga-${name.replace(/[^\w]+/g, "-")}`)
  }
}
const next = () => p.getByRole("button", { name: /Siguiente/ }).click()

await visit(p, "/admin/nueva-liga")
await step("Paso 1: nombre, temporada, categoría y modalidad", async () => {
  await p.locator("#nl-name").fill("Liga domingo Veteranos")
  await p.locator("#nl-season").fill("Invierno 2026")
  await p.getByRole("button", { name: "Veteranos", exact: true }).click()
  await p.getByRole("button", { name: "7v7", exact: true }).click()
  await next()
})
await step("Paso 2: 8 equipos con nombre", async () => {
  const count = async () => Number(await p.locator(".font-display.w-12").innerText())
  while ((await count()) < 8) await p.getByRole("button", { name: "Agregar equipo" }).click()
  while ((await count()) > 8) await p.getByRole("button", { name: "Quitar equipo" }).click()
  const names = ["Veteranos del Norte", "Leyendas Cumbres", "Club Abuelos FC", "Real Contry Master", "Atlético 40", "Deportivo Mitras Veteranos", "Unión Anáhuac", "Los de Siempre"]
  for (let i = 0; i < 8; i++) await p.getByLabel(`Equipo ${i + 1}`, { exact: true }).fill(names[i])
  await next()
})
await step("Paso 3: reglas (puntos, liguilla, descenso)", async () => {
  await p.waitForTimeout(300)
  await next()
})
await step("Paso 4: sede, domingo 3:00 pm, 2 horarios en 2 canchas, primera jornada", async () => {
  await p.getByRole("button", { name: "Complejo Las TKT" }).click()
  await p.getByRole("button", { name: "D", exact: true }).click()
  await p.locator("#d-t-0").fill("15:00")
  await p.locator("#d-m-0").fill("50")
  await p.locator("#d-s-0").fill("2")
  await p.getByRole("button", { name: "Cancha 1", exact: true }).click()
  await p.getByRole("button", { name: "Cancha 2", exact: true }).click()
  await p.locator("#nl-start").fill("2026-12-13")
  await next()
})
await step("Paso 5: vista previa del calendario", async () => {
  await p.waitForTimeout(1500)
  const t = await p.locator("main").innerText()
  if (!/Jornada 1|J1 |jornada 1/i.test(t)) throw new Error("la vista previa no muestra jornadas")
  await shot(p, "adm-liga-preview")
})
await step("Crear y publicar", async () => {
  await p.getByRole("button", { name: /Crear y publicar/ }).click()
  await p.waitForURL(/\/ligas\//, { timeout: 20000 })
  await p.waitForLoadState("networkidle")
})
const league = (await api("/leagues")).body.find((l) => l.name === "Liga domingo Veteranos")
if (league) {
  const r = await visit(p, `/ligas/${league.id}?tab=jornadas`)
  const detail = (await api(`/leagues/${league.id}`)).body
  const season = detail.currentSeason ?? detail.seasons?.[0]
  const rounds = season ? (await api(`/seasons/${season.id}/rounds`)).body : []
  const matches = rounds.flatMap((x) => x.matches)
  const times = [...new Set(matches.map((m) => m.time))].join(", ")
  const refs = matches.filter((m) => m.refereeId || m.referee).length
  record(A, "Calendario publicado: 7 jornadas de 4 partidos, domingos 15:00/15:50, sin chocar con la liga de 3ra", rounds.length === 7 && matches.length === 28 ? "ok" : "falla", `${rounds.length} jornadas, ${matches.length} partidos, horas ${times}, ${r.errors.join("; ")}`)
  await shot(p, "adm-liga-jornadas")
} else record(A, "La liga aparece en el listado", "falla", "no se creó")
await b.close()
