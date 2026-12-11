import { browser, WEB } from "./lib.mjs"
const b = await browser()
const out = []
for (const [email, paths] of [
  ["adrian.olvera@lastkt.mx", ["/inicio", "/admin", "/admin/usuarios", "/admin/equipos", "/admin/disciplina", "/admin/pagos", "/admin/bitacora", "/admin/configuracion", "/admin/nueva-liga", "/sedes", "/calendario", "/ligas", "/en-vivo", "/notificaciones", "/perfil"]],
  ["carlos.ruiz@lastkt.mx", ["/inicio", "/calendario", "/notificaciones", "/perfil"]],
  ["luis.angel@lastkt.mx", ["/inicio", "/notificaciones", "/perfil", "/calendario"]],
]) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const p = await ctx.newPage()
  p.on("console", (m) => m.type() === "error" && !/401|Failed to load resource/.test(m.text()) && out.push(`${email} ${p.url().replace(WEB, "")}: ${m.text().slice(0, 200)}`))
  p.on("pageerror", (e) => out.push(`${email} ${p.url().replace(WEB, "")}: ${String(e).slice(0, 200)}`))
  await p.goto(`${WEB}/login`, { waitUntil: "networkidle" })
  await p.locator("#login-id").fill(email); await p.locator("#login-pass").fill("demo1234")
  await p.locator("form button[type=submit]").click(); await p.waitForTimeout(2500)
  const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
  const extra = me.playerId ? [`/jugadores/${me.playerId}`] : []
  for (const path of [...paths, ...extra]) { await p.goto(`${WEB}${path}`, { waitUntil: "networkidle" }); await p.waitForTimeout(500) }
  await ctx.close()
}
console.log([...new Set(out)].join("\n") || "sin errores de consola en ningún rol")
await b.close()
