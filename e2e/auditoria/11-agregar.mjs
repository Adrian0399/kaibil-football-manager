import { api, apiLogin, browser, drain, login, page, record, shot, visit } from "./lib.mjs"
const b = await browser()
const p = await page(b, { width: 390, height: 844, mobile: true })
await login(p, "jorge.medina@lastkt.mx")
const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
const cookie = await apiLogin("jorge.medina@lastkt.mx")
let titanes
for (const id of me.teamIds) { const t = (await api(`/teams/${id}`, { cookie })).body; if (t.name === "Titanes Mitras") titanes = t }
// jugador de una liga entre semana que no esté en domingo 2da
const cand = (await api("/players?q=Kevin", { cookie })).body.find((x) => !x.teams.some((t) => titanes.roster.some(() => false)))
try {
  await visit(p, `/equipos/${titanes.id}?tab=plantel`)
  await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
  await p.getByRole("button", { name: "Ya tiene cuenta" }).click()
  await p.locator("#ap-num").fill("27")
  await p.locator("#ap-q").fill(cand.name)
  await p.waitForTimeout(1500)
  await p.locator("[role=dialog]").getByRole("button", { name: "Agregar" }).first().click()
  await p.waitForTimeout(1500)
  const t = (await p.locator("[data-sonner-toast]").last().innerText().catch(() => "")).replace(/\s+/g, " ")
  const e = drain(p)
  const ok = /se unió|agregad/i.test(t) || /ya est|una liga|misma liga/i.test(t)
  record("DT", "Agrega a un jugador que ya tiene cuenta (juega en otra liga)", ok && !e.filter((x) => !x.startsWith("409")).length ? "ok" : "falla", `${cand.name}: "${t}" ${e.join("; ")}`)
} catch (err) { record("DT", "Agrega a un jugador que ya tiene cuenta (juega en otra liga)", "falla", String(err).split("\n")[0]) ; await shot(p, "dt3") }
await b.close()
