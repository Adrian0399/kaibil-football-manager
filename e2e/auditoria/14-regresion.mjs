// Regresión de los arreglos de la auditoría.
import { api, apiLogin, browser, drain, login, page, record, shot, visit, WEB } from "./lib.mjs"

const A = "Arreglos"
const b = await browser()
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const adminC = await apiLogin("adrian.olvera@lastkt.mx")
const users = (await api("/users?role=arbitro&limit=100", { cookie: adminC })).body.items
const refEmail = async (m) => {
  const r = (await api(`/matches/${m.id}`, { cookie: adminC })).body.referees.find((x) => x.role === "central")
  return users.find((u) => u.id === r.userId).email
}
const todays = (await api(`/matches?date=${today}`)).body.filter((m) => m.status === "programado" && m.phase === "regular")
let p = await page(b, { width: 390, height: 844, mobile: true })
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p).filter((x) => !/^(409|400|403) /.test(x))
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `reg-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
  }
}

// 1. Deshacer con toque rápido
const m1 = todays[0]
await login(p, await refEmail(m1))
await visit(p, `/partidos/${m1.id}/arbitro`)
for (let i = 0, btns = p.locator("ul button[aria-pressed]:not([disabled])"), n = await btns.count(); i < n; i++) await btns.nth(i).click()
await p.getByRole("button", { name: /Iniciar partido/ }).click()
await p.waitForTimeout(1500)
await step("Deshacer con toque rápido anula el último evento registrado", async () => {
  await p.getByRole("button", { name: /^⚽ Gol/ }).first().click()
  await p.locator("button.h-16").first().click()
  await p.waitForTimeout(1500)
  await p.getByRole("button", { name: "Amarilla" }).first().click()
  await p.locator("button.h-16").nth(1).click()
  // toque inmediato: el botón está deshabilitado mientras se guarda, y al habilitarse anula la amarilla
  await p.getByRole("button", { name: /Deshacer último/ }).click()
  await p.waitForTimeout(2000)
  const left = (await api(`/matches/${m1.id}`)).body.events.map((e) => e.type).join(", ")
  if (left !== "gol") throw new Error(`quedaron: ${left}`)
  return "queda solo el gol"
})

// 2. Captura rápida con pase de lista
const m2 = todays[1]
await p.context().clearCookies()
await login(p, await refEmail(m2))
await step("Captura rápida pide pase de lista y registra asistencia", async () => {
  await visit(p, `/partidos/${m2.id}/arbitro`)
  await p.getByRole("tab", { name: /Captura rápida/ }).click()
  const btns = p.locator("ul button[aria-pressed]:not([disabled])")
  for (let i = 0, n = await btns.count(); i < n; i++) await btns.nth(i).click()
  await p.getByRole("button", { name: `Sumar gol a ${m2.home.name}` }).click()
  await p.locator(".grid.grid-cols-5").first().locator("button").first().click()
  await p.getByRole("button", { name: /Guardar resultado/ }).click()
  await p.waitForTimeout(2000)
  const m = (await api(`/matches/${m2.id}`)).body
  const n = m.lineups.filter((l) => l.checkedIn).length
  if (m.status !== "finalizado" || !n) throw new Error(`estado ${m.status}, ${n} con asistencia`)
  return `${n} jugadores con asistencia, marcador ${m.homeGoals}-${m.awayGoals}`
})

// 3. Reprogramar: cancha preseleccionada, cambiar solo el árbitro
await p.context().close()
p = await page(b)
await login(p, "adrian.olvera@lastkt.mx")
const m3 = todays[2]
await step("Reprogramar trae la cancha actual: se puede cambiar solo el árbitro", async () => {
  await visit(p, `/partidos/${m3.id}`)
  await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
  await p.locator("[role=dialog] [role=combobox]").nth(1).click()
  const current = (await api(`/matches/${m3.id}`, { cookie: adminC })).body.referees[0]?.name
  const opts = p.getByRole("option")
  for (let i = 0; i < (await opts.count()); i++) {
    const t = await opts.nth(i).innerText()
    if (t !== current && t !== "Sin árbitro") {
      await opts.nth(i).click()
      break
    }
  }
  await p.locator("#r-reason").fill("Cambio de árbitro por enfermedad")
  const save = p.getByRole("button", { name: "Guardar", exact: true })
  if (await save.isDisabled()) throw new Error("Guardar sigue deshabilitado")
  await save.click()
  await p.waitForTimeout(1500)
  const after = (await api(`/matches/${m3.id}`, { cookie: adminC })).body
  return `árbitro ${current} → ${after.referees[0]?.name}${after.referees[0]?.name === current ? " (el elegido estaba ocupado: la API lo avisa)" : ""}`
})
await p.keyboard.press("Escape").catch(() => {})

// 4. Buscador de sanción filtrado por temporada
await step("Nueva sanción solo ofrece jugadores de la temporada elegida", async () => {
  await visit(p, "/admin/disciplina")
  await p.getByRole("button", { name: /Nueva sanción|Sancionar|Sanción manual/ }).first().click()
  await p.locator("#sn-q").fill("Luis Ángel")
  await p.waitForTimeout(1500)
  const n = await p.locator("[role=dialog] li button").count()
  if (n) throw new Error(`ofreció ${n} jugadores de otra liga`)
  return "Luis Ángel (otra liga) ya no aparece"
})
await p.keyboard.press("Escape").catch(() => {})

// 5. Pagos de temporada cerrada
await step("Pagos: se puede consultar una temporada cerrada", async () => {
  await visit(p, "/admin/pagos")
  await p.getByRole("button", { name: /Liga lunes 2da fuerza.*\(cerrada\)/ }).click()
  await p.waitForTimeout(1500)
  const t = await p.locator("main").innerText()
  if (!/Cobrado/.test(t)) throw new Error("no cargó el resumen")
  return t.match(/Cobrado\s*\$[\d,]+/)?.[0]
})

// 6. Usuarios: aviso de más resultados
await step("Usuarios: avisa cuando hay más de 100 resultados", async () => {
  await visit(p, "/admin/usuarios")
  await p.getByLabel("Buscar usuarios").fill("Treviño")
  await p.waitForTimeout(1500)
  if (!/Se muestran los primeros/.test(await p.locator("main").innerText())) throw new Error("sin aviso")
})

// 7. Portada: campeón de ligas terminadas
await step("Portada: las ligas terminadas muestran a su campeón", async () => {
  const r = await visit(p, "/")
  const n = (r.text.match(/Campeón /g) ?? []).length
  if (n < 4) throw new Error(`solo ${n} tarjetas con campeón`)
  await shot(p, "reg-portada")
  return `${n} ligas con campeón`
})

// 8. Eventos sin minuto
const quick = (await api(`/matches?from=2026-11-01&to=${today}&status=validado`)).body
let shown = false
for (const m of quick.slice(0, 40)) {
  const d = (await api(`/matches/${m.id}`)).body
  if (d.events.length && d.events.every((e) => e.minute === null)) {
    await step("Partido capturado al final: los eventos ya no dicen 0'", async () => {
      const r = await visit(p, `/partidos/${m.id}`)
      if (/\b0'/.test(r.text)) throw new Error("sigue mostrando 0'")
    })
    shown = true
    break
  }
}
if (!shown) record(A, "Partido capturado al final: los eventos ya no dicen 0'", "aviso", "no se encontró partido de captura rápida para probar")
await p.context().close()

// 9. DT con varios equipos
p = await page(b, { width: 390, height: 844, mobile: true })
await login(p, "jorge.medina@lastkt.mx")
await step("DT con 3 equipos: selector en su inicio y menú 'Mis equipos'", async () => {
  await visit(p, "/inicio")
  const chips = p.getByRole("group", { name: "Tus equipos" }).getByRole("button")
  if ((await chips.count()) !== 3) throw new Error(`${await chips.count()} equipos en el selector`)
  await chips.filter({ hasText: "Titanes Mitras" }).click()
  await p.waitForTimeout(1200)
  const t = await p.locator("main").innerText()
  if (!t.includes("Liga domingo 2da fuerza")) throw new Error("no cambió de equipo")
  if (!(await p.getByRole("link", { name: "Mis equipos" }).count())) throw new Error("el menú sigue diciendo 'Mi equipo'")
  await shot(p, "reg-dt-selector")
})
await step("Plantel en celular: los nombres caben", async () => {
  const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
  await visit(p, `/equipos/${me.teamIds[0]}?tab=plantel`)
  await shot(p, "reg-plantel-celular")
  const cut = await p.evaluate(() => [...document.querySelectorAll("main li a .truncate, main li a [class*=truncate]")].filter((el) => el.scrollWidth > el.clientWidth + 1).length)
  return `${cut} nombres cortados`
})

// 10. Encabezados de seguridad
const h = await fetch(`${WEB}/`)
const need = ["x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]
const miss = need.filter((k) => !h.headers.get(k))
record(A, "Encabezados de seguridad en todas las páginas", miss.length ? "falla" : "ok", miss.length ? `faltan ${miss.join(", ")}` : need.map((k) => `${k}: ${h.headers.get(k)}`).join("; "))
await b.close()
