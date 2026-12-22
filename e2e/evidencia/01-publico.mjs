// Público (sin cuenta) y acceso: pantallas públicas en escritorio y celular, calendario, modo oscuro,
// contraseña incorrecta, código por WhatsApp, recuperar contraseña y protección de rutas.
import { api, apiLogin, browser, CELULAR, desborde, ESCRITORIO, evidencia, HOY, ir, login, pagina, texto, ultimoCodigo, verificar, WEB } from "./lib.mjs"

const ev = evidencia("publico", { titulo: "Público y acceso", cuenta: "Sin sesión (visitante); cuentas del seed para el acceso", dispositivo: "Escritorio (1280 px) y celular (390 px)" })
const b = await browser()

const leagues = (await api("/leagues")).body
const byName = (n) => leagues.find((l) => l.name === n)
const done = byName("Liga lunes 2da fuerza")
const playoff = byName("Liga domingo 1ra fuerza")
const mid = byName("Liga domingo 2da fuerza")
const month = (await api(`/matches?from=${HOY.slice(0, 8)}01&to=${HOY}`)).body
const played = month.filter((m) => m.status === "validado").at(-1)
const todayMatch = (await api(`/matches?date=${HOY}`)).body[0]
const st = (await api(`/seasons/${played.seasonId}`)).body.teams[0]
const roster = (await api(`/season-teams/${st.id}/roster`)).body
const player = roster[0]

const pantalla = (p, path, check) => async () => {
  const t = await ir(p, path)
  verificar(!/Application error|Unhandled Runtime Error|Error inesperado/i.test(t), "pantalla de error")
  const ov = await desborde(p)
  verificar(ov <= 2, `desborde horizontal de ${ov}px`)
  if (check) verificar(check.test(t), `no aparece ${check}`)
}

for (const [label, size] of [["escritorio", ESCRITORIO], ["celular", CELULAR]]) {
  const p = await pagina(b, size)
  await ev.flujo(`Navegación pública (${label})`, p, async (paso) => {
    await paso("Portada: ligas, campeones y partidos de hoy", pantalla(p, "/"))
    await paso("Listado de ligas", pantalla(p, "/ligas", /Liga/))
    await paso(`Liga terminada (${done.name}): tabla final`, pantalla(p, `/ligas/${done.id}?tab=tabla`))
    await paso("Liga terminada: liguilla y campeón", pantalla(p, `/ligas/${done.id}?tab=liguilla`))
    await paso(`Liga en liguilla (${playoff.name}): cuadro`, pantalla(p, `/ligas/${playoff.id}?tab=liguilla`))
    if (label === "escritorio")
      await paso("Liguilla: los partidos programados muestran fecha, hora y cancha", async () => {
        const t = await texto(p, "main")
        verificar(!/Cancha por definir/i.test(t), "HALLAZGO: la lista de la liguilla dice 'Por definir / Cancha por definir' aunque el partido tiene fecha, hora y cancha (p. ej. la Final). GET /seasons/:id/playoffs regresa date, time y field en null")
        verificar(!/28 de noviembre/i.test(t), "HALLAZGO: el cuadro muestra una fecha fija de demostración ('Sábado 28 de noviembre, 18:00') en el partido pendiente")
      }, { continuar: true })
    await paso(`Liga en curso (${mid.name}): tabla`, pantalla(p, `/ligas/${mid.id}?tab=tabla`))
    await paso("Liga en curso: jornadas", pantalla(p, `/ligas/${mid.id}?tab=jornadas`))
    await paso("Liga en curso: estadísticas (goleo, asistencias, tarjetas)", pantalla(p, `/ligas/${mid.id}?tab=estadisticas`))
    await paso("Liga en curso: equipos", pantalla(p, `/ligas/${mid.id}?tab=equipos`))
    await paso("Liga en curso: reglas", pantalla(p, `/ligas/${mid.id}?tab=reglas`))
    await paso(`Partido jugado: ${played.home.name} vs ${played.away.name}`, pantalla(p, `/partidos/${played.id}`))
    if (todayMatch) await paso(`Partido de hoy (programado): ${todayMatch.home.name} vs ${todayMatch.away.name}`, pantalla(p, `/partidos/${todayMatch.id}`))
    await paso(`Ficha de equipo: ${st.name}`, pantalla(p, `/equipos/${st.teamId}`))
    await paso(`Ficha de jugador: ${player.name}`, pantalla(p, `/jugadores/${player.playerId}`))
    await paso("Partidos en vivo", pantalla(p, "/en-vivo"))
    await paso("Sedes y canchas", pantalla(p, "/sedes"))
    await paso("Aviso de privacidad", pantalla(p, "/privacidad"))
  })
  await p.context().close()
}

{
  const p = await pagina(b, ESCRITORIO)
  await ev.flujo("Calendario por mes y filtro por liga", p, async (paso) => {
    await paso("Calendario del mes actual", pantalla(p, "/calendario"))
    await paso("Mes siguiente", async () => {
      await p.getByRole("button", { name: "Mes siguiente" }).click()
      await p.waitForLoadState("networkidle")
    })
    await paso("Regresa al mes actual y elige un día con partidos", async () => {
      await p.getByRole("button", { name: "Mes anterior" }).click()
      await p.waitForLoadState("networkidle")
      await p.locator("button[aria-label*='partidos']").first().click()
      await p.waitForLoadState("networkidle")
    })
    await paso("Filtra por una liga", async () => {
      const chips = p.getByRole("radiogroup", { name: "Filtrar partidos" }).getByRole("radio")
      verificar((await chips.count()) > 1, "no hay filtro de ligas")
      const chip = chips.nth(1)
      const label = await chip.innerText()
      await chip.click()
      await p.waitForLoadState("networkidle")
      return `filtro: ${label}`
    })
  })
  await p.context().close()
}

{
  const p = await pagina(b, { ...CELULAR, dark: true })
  await ev.flujo("Modo oscuro (sigue la preferencia del teléfono)", p, async (paso) => {
    await paso("Portada en modo oscuro", async () => {
      await ir(p, "/")
      const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor)
      verificar(Number(bg.match(/\d+/)?.[0] ?? 255) < 60, `fondo ${bg}`)
      return `fondo ${bg}`
    })
    await paso(`Liga en modo oscuro`, pantalla(p, `/ligas/${mid.id}?tab=tabla`))
  })
  await p.context().close()
}

// ---------------------------------------------------------------- acceso
{
  const p = await pagina(b, CELULAR)
  await ev.flujo("Entrar con contraseña incorrecta", p, async (paso) => {
    await paso("Pantalla de entrada", () => ir(p, "/login").then(() => ""))
    await paso("Escribe correo y una contraseña equivocada", async () => {
      await p.locator("#login-id").fill("adrian.olvera@lastkt.mx")
      await p.locator("#login-pass").fill("equivocada123")
    })
    await paso("Muestra el error y no entra", async () => {
      await p.locator("form button[type=submit]").click()
      await p.waitForTimeout(1200)
      const t = await p.locator("body").innerText()
      verificar(p.url().includes("/login"), "entró con contraseña equivocada")
      return t.match(/[^\n]*(no coinciden|incorrect|inválid)[^\n]*/i)?.[0] ?? ""
    }, { esperados: [401] })
  })

  await ev.flujo("Entrar con código por WhatsApp", p, async (paso) => {
    await paso("Elige 'Código por WhatsApp' y escribe su teléfono", async () => {
      await ir(p, "/login")
      await p.getByText("Código por WhatsApp").click()
      await p.locator("#login-id").fill("8180001451")
    })
    await paso("Pide el código", async () => {
      await p.locator("form button[type=submit]").click()
      await p.waitForTimeout(1500)
    })
    await paso("Escribe el código (leído del log de la API: aún no se envía por WhatsApp)", async () => {
      const otp = ultimoCodigo("8180001451")
      verificar(otp, "no se generó código")
      await p.locator("#login-otp").fill(otp)
      return `código ${otp}`
    })
    await paso("Entra a su inicio", async () => {
      await p.locator("form button[type=submit]").click()
      await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 10000 })
      await p.waitForLoadState("networkidle")
    })
    await paso("Cierra sesión desde el menú de la cuenta", async () => {
      await ir(p, "/perfil")
      const out = p.getByRole("button", { name: /Cerrar sesión/ })
      if (await out.count()) await out.first().click()
      else {
        await p.getByRole("banner").getByRole("button").last().click()
        await p.getByRole("menuitem", { name: /Cerrar sesión/ }).click()
      }
      await p.waitForTimeout(1500)
      const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.status))
      verificar(me === 401, `la sesión sigue abierta (${me})`)
      return "GET /auth/me → 401 (observación: al salir, la pantalla aún pide 5 datos que responden 401)"
    }, { esperados: [401] })
  })
  await p.context().close()
}

{
  const p = await pagina(b, CELULAR)
  const who = "ana.lucia@lastkt.mx"
  await ev.flujo("Recuperar contraseña", p, async (paso) => {
    await paso("Pantalla 'Recuperar acceso'", () => ir(p, "/recuperar").then(() => ""))
    await paso("Escribe su correo y pide el código", async () => {
      await p.locator("#rec-id").fill(who)
      await p.locator("form button[type=submit]").click()
      await p.waitForTimeout(1500)
    })
    await paso("Escribe el código y la nueva contraseña dos veces", async () => {
      const code = ultimoCodigo(who)
      verificar(code, "no se generó código")
      await p.locator("#rec-code").fill(code)
      await p.locator("#rec-p1").fill("NuevaClave2026")
      await p.locator("#rec-p2").fill("NuevaClave2026")
      return `código ${code} (leído del log de la API)`
    })
    await paso("Guarda y entra con la contraseña nueva", async () => {
      await p.locator("form button[type=submit]").click()
      await p.waitForTimeout(2000)
      const c = await apiLogin(who, "NuevaClave2026")
      // Se deja la contraseña como estaba para los demás scripts
      const back = await api("/auth/password/change", { method: "POST", body: { current: "NuevaClave2026", password: "demo1234" }, cookie: c })
      verificar(back.status < 300, "no se pudo restaurar la contraseña de prueba")
      return "la contraseña nueva funciona"
    })
  })
  await p.context().close()
}

{
  const p = await pagina(b, ESCRITORIO)
  await ev.flujo("Rutas protegidas sin sesión", p, async (paso) => {
    for (const path of ["/perfil", "/notificaciones", "/admin"]) {
      await paso(`Abre ${path} sin sesión: pide entrar`, async () => {
        const t = await ir(p, path)
        verificar(/entrar|inicia sesión|no tienes acceso/i.test(t) || p.url().includes("/login"), "muestra contenido privado")
        return p.url().replace(WEB, "")
      })
    }
  })
  await p.context().close()
}

ev.cerrar()
await b.close()
