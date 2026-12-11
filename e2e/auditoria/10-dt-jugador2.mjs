// DT y jugador, segunda pasada.
import { api, apiLogin, browser, drain, login, page, record, shot, visit } from "./lib.mjs"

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
    await shot(p, `${A}2-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
  }
}
const lastToast = async () => {
  await p.waitForTimeout(1200)
  return (await p.locator("[data-sonner-toast]").last().innerText().catch(() => "")).replace(/\s+/g, " ")
}
await login(p, "jorge.medina@lastkt.mx")
const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
const cookie = await apiLogin("jorge.medina@lastkt.mx")
// Titanes Mitras (domingo 2da, temporada en curso)
let titanes
for (const id of me.teamIds) {
  const t = (await api(`/teams/${id}`, { cookie })).body
  if (t.name === "Titanes Mitras") titanes = t
}
await step("Entra a su otro equipo solo escribiendo la dirección (no hay selector)", async () => {
  const r = await visit(p, `/equipos/${titanes.id}?tab=plantel`)
  return `${r.ms} ms`
})
await step("Agrega a un jugador que ya tiene cuenta (juega en otra liga)", async () => {
  await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
  await p.getByRole("button", { name: "Ya tiene cuenta" }).click()
  await p.locator("#ap-q").fill("Ana Lucía")
  await p.waitForTimeout(1500)
  const txt = await p.locator("[role=dialog]").innerText()
  await shot(p, "dt-agregar-existente")
  const choose = p.locator("[role=dialog] ul button, [role=dialog] li button").first()
  if (!(await choose.count())) throw new Error(`sin resultados: ${txt.slice(0, 120)}`)
  await choose.click()
  return await lastToast()
})
await p.keyboard.press("Escape").catch(() => {})
await step("Marca lesionado y lo regresa (Recuperado)", async () => {
  await visit(p, `/equipos/${titanes.id}?tab=plantel`)
  await p.getByRole("button", { name: /^Marcar lesionado a / }).first().click()
  await p.waitForTimeout(1500)
  const roster1 = (await api(`/teams/${titanes.id}`, { cookie })).body.roster
  const hurt = roster1.filter((r) => r.status === "lesionado").length
  await p.getByRole("button", { name: /^Dar de alta a / }).first().click()
  await p.waitForTimeout(1500)
  const roster2 = (await api(`/teams/${titanes.id}`, { cookie })).body.roster
  return `lesionados: ${hurt} → ${roster2.filter((r) => r.status === "lesionado").length}`
})
await step("Alineación del próximo partido: 7 titulares en la cancha", async () => {
  await visit(p, `/equipos/${titanes.id}?tab=alineacion`)
  const players = p.locator("ul button[aria-pressed]")
  for (let i = 0; (await p.locator("ul button[aria-pressed=true]").count()) < 7 && i < (await players.count()); i++) {
    const btn = players.nth(i)
    if ((await btn.isEnabled()) && (await btn.getAttribute("aria-pressed")) === "false") await btn.click()
  }
  await p.getByRole("button", { name: /Guardar alineación/ }).click()
  await shot(p, "dt-alineacion-ok")
  return await lastToast()
})
await p.context().close()

A = "Jugador"
p = await page(b, { width: 390, height: 844, mobile: true })
await login(p, "luis.angel@lastkt.mx")
await step("Cambia su contraseña desde el perfil", async () => {
  await visit(p, "/perfil")
  await p.locator("#pf-cur").fill("demo1234")
  await p.locator("#pf-new").fill("ToroLuis2026")
  await p.getByRole("button", { name: "Cambiar contraseña" }).click()
  const t = await lastToast()
  const c = await apiLogin("luis.angel@lastkt.mx", "ToroLuis2026")
  if (!c.includes("=")) throw new Error(`no cambió: "${t}"`)
  const back = await api("/auth/password/change", { method: "POST", cookie: c, body: { current: "ToroLuis2026", password: "demo1234" } })
  if (back.status >= 300) throw new Error(`no se pudo regresar: ${JSON.stringify(back.body).slice(0, 100)}`)
  return t
})
await b.close()
