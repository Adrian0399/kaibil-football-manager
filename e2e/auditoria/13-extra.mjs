import { api, browser, drain, login, OUT, overflow, page, record, shot, visit } from "./lib.mjs"

const b = await browser()
// Admin en celular
let p = await page(b, { width: 390, height: 844, mobile: true })
await login(p, "adrian.olvera@lastkt.mx")
const bad = []
for (const path of ["/admin", "/admin/usuarios", "/admin/equipos", "/admin/disciplina", "/admin/pagos", "/admin/bitacora", "/admin/configuracion", "/admin/nueva-liga", "/sedes"]) {
  const r = await visit(p, path)
  const ov = await overflow(p)
  if (ov > 2 || r.errors.length) bad.push(`${path}: ${ov > 2 ? `desborde ${ov}px ` : ""}${r.errors.join("; ")}`)
  if (ov > 2) await shot(p, `cel-admin${path.replace(/\//g, "-")}`)
}
record("Diseño", "Pantallas del admin en celular (390 px)", bad.length ? "aviso" : "ok", bad.join(" | ") || "sin desbordes ni errores")

// Abrir nueva temporada de una liga terminada
const done = (await api("/leagues")).body.find((l) => l.name === "Liga lunes 2da fuerza")
try {
  await p.context().close()
  p = await page(b)
  await login(p, "adrian.olvera@lastkt.mx")
  await visit(p, `/ligas/${done.id}?tab=temporada`)
  await p.getByRole("button", { name: /Abrir nueva temporada/ }).click()
  await p.locator("#ns-name").fill("Invierno 2027")
  await p.locator("#ns-start").fill("2027-01-11")
  const keep = p.locator("#ns-teams")
  if ((await keep.count()) && (await keep.getAttribute("aria-checked")) === "false") await keep.click()
  await p.getByRole("button", { name: /Crear|Abrir/ }).last().click()
  await p.waitForTimeout(2000)
  const d = (await api(`/leagues/${done.id}`)).body
  const s = d.currentSeason ?? d.seasons?.find((x) => x.name === "Invierno 2027")
  const teams = s ? (await api(`/seasons/${s.id}`)).body.teams.length : 0
  const e = drain(p)
  record("Admin", "Abrir nueva temporada de una liga terminada (con los mismos equipos)", s && !e.length ? "ok" : "falla", s ? `${s.name}: ${s.status}, ${teams} equipos inscritos ${e.join("; ")}` : `no se creó ${e.join("; ")}`)
  await shot(p, "adm-nueva-temporada")
} catch (err) {
  record("Admin", "Abrir nueva temporada de una liga terminada (con los mismos equipos)", "falla", String(err).split("\n")[0])
  await shot(p, "adm-nueva-temporada-falla")
}

// Modo oscuro
const dark = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" })
const dp = await dark.newPage()
await dp.goto("http://localhost:3000/", { waitUntil: "networkidle" })
await dp.screenshot({ path: `${OUT}/oscuro-portada.png` })
const bg = await dp.evaluate(() => getComputedStyle(document.body).backgroundColor)
record("Diseño", "Modo oscuro automático", /rgb\((\d+), (\d+), (\d+)\)/.test(bg) && Number(bg.match(/\d+/)[0]) < 60 ? "ok" : "aviso", `fondo ${bg}`)
await b.close()
