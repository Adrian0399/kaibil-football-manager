// Capturista (rol "asistente"): el admin lo invita, se registra con el código y captura un partido de hoy.
import { api, apiLogin, aviso, browser, CELULAR, ESCRITORIO, evidencia, HOY, ir, login, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = process.env.CAPTURISTA_EMAIL ?? "paola.rangel@lastkt.mx"
const PASS = "Capturista2026"
const ev = evidencia("capturista", { titulo: "Capturista", cuenta: `${EMAIL} (Paola Rangel, creada en la prueba con invitación del admin)`, dispositivo: "Celular (390 px); la invitación en escritorio" })
const b = await browser()

const todays = (await api(`/matches?date=${HOY}`)).body.filter((m) => m.status === "programado" && m.phase === "regular")
const match = todays.at(-1)
verificar(match, "no hay partidos de temporada regular hoy")

// 1. El admin invita al capturista
let code = ""
{
  const a = await pagina(b, ESCRITORIO)
  await ev.flujo("El administrador invita a un capturista", a, async (paso) => {
    await paso("El admin abre 'Invitar usuario' y elige Capturista", async () => {
      await login(a, "adrian.olvera@lastkt.mx")
      await ir(a, "/admin/usuarios")
      await a.getByRole("button", { name: /Invitar usuario/ }).first().click()
      await a.getByRole("button", { name: "Capturista", exact: true }).click()
      await a.locator("#iu-name").fill("Paola Rangel Treviño")
      await a.locator("#iu-contact").fill(EMAIL)
    })
    await paso("Envía la invitación: código y enlace para compartir", async () => {
      await a.getByRole("button", { name: /Enviar invitación/ }).click()
      await a.waitForTimeout(1200)
      const t = await texto(a, "[role=dialog]")
      const inv = (await api("/invites", { cookie: await apiLogin("adrian.olvera@lastkt.mx") })).body
      code = (Array.isArray(inv) ? inv : inv.items).find((i) => i.contact === EMAIL || i.name === "Paola Rangel Treviño")?.code ?? t.match(/\b[A-Z0-9]{3,6}-[A-Z0-9]{3,6}\b/)?.[0]
      verificar(code, "no se obtuvo el código")
      return `código ${code}`
    })
  })
  await a.context().close()
}

const p = await pagina(b, CELULAR)
await ev.flujo("Registro con el código de invitación", p, async (paso) => {
  await paso("Abre 'Registro' y escribe el código", async () => {
    await ir(p, "/registro")
    await p.locator("#reg-code").fill(code)
  })
  await paso("La app reconoce la invitación como capturista", async () => {
    await p.locator("form button[type=submit]").click()
    await p.waitForTimeout(1500)
    verificar(/capturista/i.test(await texto(p, "main")), "no dice que es capturista")
  })
  await paso("Llena nombre, correo, teléfono y contraseña; acepta el aviso de privacidad", async () => {
    await p.locator("#reg-name").fill("Paola Rangel Treviño")
    await p.locator("#reg-email").fill(EMAIL)
    await p.locator("#reg-phone").fill(process.env.CAPTURISTA_TEL ?? "8126660099")
    await p.locator("#reg-pass").fill(PASS)
    await p.getByRole("checkbox").check()
  })
  await paso("Crea su cuenta y entra a su inicio", async () => {
    await p.getByRole("button", { name: "Crear mi cuenta" }).click()
    await p.waitForURL(/\/inicio/, { timeout: 15000 })
    await p.waitForLoadState("networkidle")
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.activeRole === "asistente", `rol ${me.activeRole}`)
    return `rol: ${me.activeRole}`
  })
})

await ev.flujo("Inicio del capturista", p, async (paso) => {
  await paso("Inicio: todos los partidos de hoy (puede registrar cualquiera)", async () => {
    const t = await ir(p, "/inicio")
    verificar(t.includes(match.home.name), "HALLAZGO: dice 'No tienes partidos asignados hoy' y lo presenta como 'árbitro'. GET /matches?mine=true no filtra para el capturista y devuelve 300 partidos antiguos, sin los de hoy")
  }, { continuar: true })
  await paso("Calendario", () => ir(p, "/calendario").then(() => ""))
})

await ev.flujo(`Captura en vivo: ${match.home.name} vs ${match.away.name}`, p, async (paso) => {
  await paso("Abre el partido: botón 'Registrar partido'", async () => {
    await ir(p, `/partidos/${match.id}`)
    await p.locator("a", { hasText: "Registrar partido" }).first().click()
    await p.waitForURL(/\/arbitro/)
    await p.waitForLoadState("networkidle")
  })
  await paso("Pase de lista de los dos equipos", async () => {
    const btns = p.locator("ul button[aria-pressed]:not([disabled])")
    const n = await btns.count()
    for (let i = 0; i < n; i++) await btns.nth(i).click()
    return `${n} jugadores presentes`
  })
  await paso("Inicia el partido", async () => {
    await p.getByRole("button", { name: /Iniciar partido/ }).click()
    await p.waitForTimeout(1500)
    verificar((await api(`/matches/${match.id}`)).body.status === "en_vivo", "no quedó en vivo")
  })
  await paso("Registra un gol del local", async () => {
    await p.getByRole("button", { name: /^⚽ Gol/ }).first().click()
    await p.locator("button.h-16").first().click()
    await p.waitForTimeout(1000)
  })
  await paso("Registra una tarjeta amarilla", async () => {
    await p.getByRole("button", { name: "Amarilla" }).first().click()
    await p.locator("button.h-16").nth(1).click()
    await p.waitForTimeout(1000)
  })
  await paso("Medio tiempo e inicio del 2.º tiempo", async () => {
    await p.getByRole("button", { name: /Medio tiempo/ }).click()
    await p.waitForTimeout(800)
    await p.getByRole("button", { name: /Iniciar 2.º tiempo/ }).click()
    await p.waitForTimeout(800)
  })
  await paso("Gol del visitante", async () => {
    await p.getByRole("button", { name: /^⚽ Gol/ }).last().click()
    await p.locator("button.h-16").first().click()
    await p.waitForTimeout(1000)
  })
  await paso("Termina el partido (con confirmación)", async () => {
    await p.getByRole("button", { name: /Terminar partido/ }).first().click()
    await p.getByRole("alertdialog").getByRole("button", { name: /Terminar partido/ }).click()
    await p.waitForTimeout(1500)
  })
  await paso("Firma y cierra la cédula", async () => {
    await p.locator("#notes").fill("Capturado por la mesa de control.")
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(2000)
    const m = (await api(`/matches/${match.id}`)).body
    verificar(m.status === "validado", `quedó ${m.status}`)
    return `${m.homeGoals}-${m.awayGoals}, validado`
  })
  await paso("Partido público con la cédula", () => ir(p, `/partidos/${match.id}`).then(() => ""))
})

await ev.flujo("Lo que el capturista no puede hacer", p, async (paso) => {
  await paso("No entra a la administración (/admin/usuarios)", async () => {
    const t = await ir(p, "/admin/usuarios")
    verificar(/no tienes acceso/i.test(t) || !p.url().includes("/admin"), "entró a /admin/usuarios")
  }, { esperados: [403] })
  await paso("La API le niega editar un equipo (403)", async () => {
    const st = (await api(`/seasons/${match.seasonId}`)).body.teams[0]
    const status = await p.evaluate((id) => fetch(`/api/teams/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Cambio no permitido" }) }).then((r) => r.status), st.teamId)
    verificar(status === 403, `respondió ${status}`)
    return "PATCH /teams → 403"
  }, { esperados: [403] })
})

await ev.flujo("Perfil y avisos", p, async (paso) => {
  await paso("Notificaciones", () => ir(p, "/notificaciones").then(() => ""))
  await paso("Perfil", () => ir(p, "/perfil").then(() => ""))
  await paso("Cierra sesión desde el perfil", async () => {
    await p.getByRole("button", { name: /Cerrar sesión/ }).click()
    await p.waitForTimeout(1500)
    verificar((await p.evaluate(() => fetch("/api/auth/me").then((r) => r.status))) === 401, "la sesión sigue abierta")
  }, { esperados: [401] })
})

ev.cerrar()
await b.close()
