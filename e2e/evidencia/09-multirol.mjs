// Usuario con dos roles (se agrega al documento del jugador): Luis Ángel es jugador y, desde 08, DT de Toros Mitras.
import { browser, CELULAR, evidencia, ir, login, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = "luis.angel@lastkt.mx"
const ev = evidencia("jugador", { titulo: "Jugador", cuenta: "" }, { anexar: true })
const b = await browser()
const p = await pagina(b, CELULAR)
const menu = () => p.locator("header button[aria-haspopup]").last().click()

await ev.flujo("Cambiar de rol (jugador y DT en la misma cuenta)", p, async (paso) => {
  await paso("Entra con su cuenta (tiene dos roles)", async () => {
    await login(p, EMAIL)
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.roles.length > 1, `solo tiene el rol ${me.roles.join(", ")}`)
    return `roles: ${me.roles.join(", ")}; activo: ${me.activeRole}`
  })
  await paso("El menú de la cuenta ofrece sus dos roles", async () => {
    await menu()
    await p.getByRole("menuitem", { name: /^Jugador/ }).waitFor({ timeout: 5000 })
    verificar(await p.getByRole("menuitem", { name: /Director técnico/ }).count(), "no ofrece el rol de DT")
  })
  await paso("Cambia a Jugador: ve sus partidos", async () => {
    // el menú sigue abierto del paso anterior
    await p.getByRole("menuitem", { name: /^Jugador/ }).click()
    await p.waitForLoadState("networkidle")
    await p.waitForTimeout(1200)
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.activeRole === "jugador", `rol activo ${me.activeRole}`)
    await ir(p, "/inicio")
  })
  await paso("Cambia a Director técnico: ve el inicio de su equipo", async () => {
    await menu()
    await p.getByRole("menuitem", { name: /Director técnico/ }).click()
    await p.waitForLoadState("networkidle")
    await p.waitForTimeout(1200)
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.activeRole === "dt", `rol activo ${me.activeRole}`)
    const t = await ir(p, "/inicio")
    verificar(/Toros Mitras/.test(t), "no muestra su equipo")
  })
})
ev.cerrar()
await b.close()
