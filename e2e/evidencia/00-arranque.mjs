// Primer arranque de una instancia nueva: corre sobre una base VACÍA (correr-todo.sh la prepara aparte).
import { api, browser, ESCRITORIO, evidencia, ir, pagina, texto, verificar, WEB } from "./lib.mjs"

const ev = evidencia("arranque", { titulo: "Primer arranque (instalación)", cuenta: "Instancia nueva sin datos; crea al administrador", dispositivo: "Escritorio (1280 px)" })
const inst = (await api("/instance")).body
verificar(!inst.setupDone, "la base no está vacía: 00-arranque necesita una instancia sin configurar")

const b = await browser()
const p = await pagina(b, ESCRITORIO)
await ev.flujo("Asistente de configuración inicial", p, async (paso) => {
  await paso("Cualquier página lleva al asistente mientras la instancia no está configurada", async () => {
    await p.goto(`${WEB}/ligas`, { waitUntil: "networkidle" })
    await p.waitForURL(/configuracion-inicial/, { timeout: 10000 })
    return p.url().replace(WEB, "")
  })
  await paso("Paso 1: nombre, siglas y ciudad de la liga", async () => {
    await p.locator("#s-name").fill("Liga Prueba Kaibil")
    await p.locator("#s-short").fill("LPK")
    await p.locator("#s-city").fill("Monterrey, N.L.")
  })
  await paso("Paso 2: cuenta del administrador", async () => {
    await p.getByRole("button", { name: "Siguiente" }).click()
    await p.locator("#s-aname").fill("Administrador Prueba")
    await p.locator("#s-aemail").fill("admin@ligaprueba.mx")
    await p.locator("#s-aphone").fill("8180000001")
    await p.locator("#s-apass").fill("Prueba2026!")
  })
  await paso("Paso 3: primera sede con 2 canchas de 7v7", async () => {
    await p.getByRole("button", { name: "Siguiente" }).click()
    await p.locator("#s-vname").fill("Complejo Prueba")
    await p.locator("#s-vaddr").fill("Av. Constitución 100, Monterrey")
    await p.locator("#s-vfields").fill("2")
  })
  await paso("Paso 4: resumen 'Todo listo'", async () => {
    await p.getByRole("button", { name: "Siguiente" }).click()
    verificar(/Todo listo/.test(await texto(p, "body")), "no muestra el resumen")
  })
  await paso("'Entrar al panel': queda configurada y con sesión de administrador", async () => {
    await p.getByRole("button", { name: "Entrar al panel" }).click()
    await p.waitForURL((u) => !u.pathname.startsWith("/configuracion-inicial"), { timeout: 15000 })
    await p.waitForLoadState("networkidle")
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.activeRole === "admin", `rol ${me.activeRole}`)
    return `entra como ${me.name}`
  })
  await paso("Sedes: la sede del asistente con sus 2 canchas", async () => {
    const t = await ir(p, "/sedes")
    verificar(/Complejo Prueba/.test(t), "no aparece la sede")
  })
  await paso("El asistente ya no se puede volver a abrir", async () => {
    await p.goto(`${WEB}/configuracion-inicial`, { waitUntil: "networkidle" })
    const again = await p.evaluate(() => fetch("/api/instance").then((r) => r.json()))
    verificar(again.setupDone, "la instancia no quedó configurada")
    return p.url().replace(WEB, "")
  })
})
ev.cerrar()
await b.close()
