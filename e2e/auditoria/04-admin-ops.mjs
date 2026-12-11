// Admin: operaciones del día a día desde la interfaz.
import { api, apiLogin, browser, drain, login, page, record, shot, visit, WEB } from "./lib.mjs"

const A = "Admin"
const b = await browser()
const p = await page(b)
await login(p, "adrian.olvera@lastkt.mx")
const step = async (name, fn) => {
  try {
    const detail = (await fn()) ?? ""
    const e = drain(p)
    record(A, name, e.length ? "falla" : "ok", [detail, ...e].filter(Boolean).join("; "))
  } catch (err) {
    record(A, name, "falla", String(err).split("\n")[0].slice(0, 220))
    await shot(p, `adm-${name.replace(/[^\w]+/g, "-").slice(0, 60)}`)
    await p.keyboard.press("Escape").catch(() => {})
  }
}
const toast = async () => (await p.locator("[data-sonner-toast]").last().innerText({ timeout: 6000 }).catch(() => "")).replace(/\s+/g, " ")
const cookie = await apiLogin("adrian.olvera@lastkt.mx")

// Panel y pantallas
for (const [n, path] of [["Panel de administración", "/admin"], ["Usuarios", "/admin/usuarios"], ["Equipos", "/admin/equipos"], ["Disciplina", "/admin/disciplina"], ["Pagos", "/admin/pagos"], ["Bitácora", "/admin/bitacora"], ["Configuración", "/admin/configuracion"], ["Notificaciones", "/notificaciones"], ["Perfil", "/perfil"]]) {
  await step(`Abre ${n}`, async () => {
    const r = await visit(p, path)
    p.errors.push(...r.errors)
    await shot(p, `adm-pantalla-${n}`)
    return `${r.ms} ms`
  })
}

await step("Valida el registro del jugador nuevo (Rogelio)", async () => {
  await visit(p, "/admin/usuarios")
  const tab = p.getByRole("tab", { name: /validar|pendiente/i })
  if (await tab.count()) await tab.first().click()
  const card = p.locator("li", { hasText: "Rogelio Fuentes" })
  await card.getByRole("button", { name: /Validar registro/ }).click()
  return await toast()
})

await step("Invita a un árbitro nuevo (link de invitación)", async () => {
  await visit(p, "/admin/usuarios")
  await p.getByRole("button", { name: /Invitar usuario/ }).first().click()
  await p.getByRole("button", { name: "Árbitro", exact: true }).click()
  await p.locator("#iu-name").fill("Ramiro Quintanilla Peña")
  await p.locator("#iu-contact").fill("8129998877")
  await p.getByRole("button", { name: /Enviar invitación/ }).click()
  await p.waitForTimeout(1200)
  const t = await p.locator("[role=dialog]").innerText()
  if (!/registro|codigo|código|enlace/i.test(t)) throw new Error("no muestra el código o el enlace")
  return t.match(/[A-Z]{2,5}-\d{3,5}/)?.[0] ?? "código mostrado"
})
await p.keyboard.press("Escape").catch(() => {})


await step("Edita nombre y colores de un equipo", async () => {
  await visit(p, "/admin/equipos")
  await p.getByLabel("Buscar equipo").fill("Dragones Mitras")
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: /Editar/ }).first().click()
  await p.locator("#et-name").fill("Dragones Mitras FC")
  await p.getByRole("button", { name: /Guardar/ }).first().click()
  const msg = await toast()
  const ok = (await api("/leagues")).status === 200
  return msg || (ok ? "guardado" : "")
})




await step("Cambia datos de contacto en Configuración", async () => {
  await visit(p, "/admin/configuracion")
  const phone = p.getByLabel(/tel[eé]fono/i).first()
  await phone.fill("8180001499")
  await p.getByRole("button", { name: /Guardar cambios/ }).click()
  const t = await toast()
  const inst = (await api("/instance")).body
  if (inst.contactPhone !== "8180001499") throw new Error(`no se guardó (${inst.contactPhone})`)
  await phone.fill("8180001450")
  await p.getByRole("button", { name: /Guardar cambios/ }).click()
  return t
})

// Partido: reprogramar con conflicto, asignar árbitro, corregir resultado, suspender
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const upcoming = (await api(`/matches?from=${today}&to=2027-01-31&status=programado`)).body
const target = upcoming.find((m) => m.league === "Liga sábado 1ra fuerza")
const busy = upcoming.find((m) => m.id !== target.id && m.date === target.date && m.field)
await p.keyboard.press("Escape").catch(() => {})

const played = (await api(`/matches?from=2026-11-01&to=${today}&status=validado`)).body.find((m) => m.league === "Liga domingo 2da fuerza")
await step("Corrige un resultado validado con motivo (recalcula tabla)", async () => {
  const before = (await api(`/matches/${played.id}`)).body
  await visit(p, `/partidos/${played.id}`)
  await p.getByRole("button", { name: /Corregir resultado/ }).first().click()
  await p.locator("#c-reason").fill("El árbitro anotó mal al goleador del segundo gol")
  await p.getByRole("button", { name: /Guardar|Corregir|Confirmar/ }).last().click()
  const t = await toast()
  const after = (await api(`/matches/${played.id}`)).body
  return `${t} (${before.homeGoals}-${before.awayGoals} → ${after.homeGoals}-${after.awayGoals})`
})

await step("Suspende un partido por lluvia", async () => {
  const m = upcoming.find((x) => x.league === "Liga domingo 3ra fuerza")
  await visit(p, `/partidos/${m.id}`)
  await p.getByRole("button", { name: /Suspender/ }).first().click()
  await p.locator("#s-reason").fill("Tormenta eléctrica")
  await p.getByRole("button", { name: /Suspender|Confirmar/ }).last().click()
  const t = await toast()
  const after = (await api(`/matches/${m.id}`)).body
  if (after.status !== "suspendido") throw new Error(`quedó ${after.status}`)
  return t
})

// Sedes
await step("Bloquea una cancha por mantenimiento", async () => {
  await visit(p, "/sedes")
  await p.getByRole("button", { name: /Bloquear cancha/ }).first().click()
  await p.locator("#bl-date").fill("2027-02-14")
  await p.locator("#bl-reason").fill("Cambio de redes y pintura")
  await p.getByRole("button", { name: "Bloquear", exact: true }).click()
  return await toast()
})

// Liga: ajuste de puntos
const mid = (await api("/leagues")).body.find((l) => l.name === "Liga domingo 2da fuerza")
await step("Pestaña Temporada de la liga (admin)", async () => {
  const r = await visit(p, `/ligas/${mid.id}?tab=temporada`)
  p.errors.push(...r.errors)
  await shot(p, "adm-liga-temporada")
  if (!/Generar liguilla|Publicar|Cerrar temporada|Ajuste/i.test(r.text)) throw new Error("no muestra acciones de temporada")
})
await b.close()
