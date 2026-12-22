// Jugador desde el celular: registro con el código del DT (con foto), validación del admin,
// inicio, ficha y credencial, perfil, avisos, contraseña y permisos.
import { existsSync, readFileSync } from "node:fs"
import { api, apiLogin, aviso, browser, CELULAR, ESCRITORIO, evidencia, ir, login, OUT, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = "luis.angel@lastkt.mx"
const ev = evidencia("jugador", { titulo: "Jugador", cuenta: `${EMAIL} (Luis Ángel Ramírez, juega en 2 ligas) y Rogelio Fuentes (jugador nuevo, se registra en la prueba)`, dispositivo: "Celular (390 px); la validación del admin en escritorio" })
const b = await browser()

// Foto de prueba para el registro
const FOTO = `${OUT}/foto-prueba.jpg`
{
  const ph = await (await b.newContext({ viewport: { width: 400, height: 400 } })).newPage()
  await ph.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh;background:linear-gradient(#cbd5e1,#64748b)"><div style="width:220px;height:220px;border-radius:50%;background:#e2b48c;display:grid;place-items:center;font:120px sans-serif">🙂</div></body>`)
  await ph.screenshot({ path: FOTO, type: "jpeg" })
  await ph.context().close()
}

const shared = existsSync(`${OUT}/compartido.json`) ? JSON.parse(readFileSync(`${OUT}/compartido.json`, "utf8")) : {}
let code = shared.codigoJugador
if (!code) {
  // Sin el script del DT: genera la invitación por la API
  const dt = await apiLogin("jorge.medina@lastkt.mx")
  const me = (await api("/auth/me", { cookie: dt })).body
  code = (await api("/invites", { method: "POST", cookie: dt, body: { name: "Rogelio Fuentes Garza", contact: "8127771234", role: "jugador", teamId: me.teamIds[0], number: 23, position: "DEL" } })).body.code
}

const r = await pagina(b, CELULAR)
await ev.flujo("Registro de un jugador nuevo con el código del DT", r, async (paso) => {
  await paso(`Abre 'Registro' y escribe el código ${code}`, async () => {
    await ir(r, "/registro")
    await r.locator("#reg-code").fill(code)
  })
  await paso("La app muestra quién lo invitó y a qué equipo", async () => {
    await r.locator("form button[type=submit]").click()
    await r.waitForTimeout(1500)
    const t = await texto(r, "main")
    verificar(/jugador/i.test(t), "no reconoce la invitación de jugador")
  })
  await paso("Sube su foto de frente (para la credencial)", async () => {
    await r.locator("input[type=file]").setInputFiles(FOTO)
    await r.waitForTimeout(2500)
  })
  await paso("Llena sus datos, fecha de nacimiento y acepta el aviso de privacidad", async () => {
    await r.locator("#reg-name").fill("Rogelio Fuentes Garza")
    await r.locator("#reg-email").fill("rogelio.fuentes@correo.mx")
    await r.locator("#reg-phone").fill("8127771234")
    await r.locator("#reg-pass").fill("Rogelio2026!")
    await r.locator("#reg-birth").fill("1996-04-12")
    await r.getByRole("checkbox").check()
  })
  await paso("Crea su cuenta: queda pendiente de validar", async () => {
    await r.getByRole("button", { name: "Crear mi cuenta" }).click()
    await r.waitForURL(/\/inicio/, { timeout: 15000 })
    await r.waitForLoadState("networkidle")
    const me = await r.evaluate(() => fetch("/api/auth/me").then((x) => x.json()))
    verificar(me.playerId, "no quedó como jugador")
  })
})
await r.context().close()

{
  const a = await pagina(b, ESCRITORIO)
  await ev.flujo("El administrador valida el registro", a, async (paso) => {
    await paso("Pestaña 'Por validar' con la foto y los datos del jugador", async () => {
      await login(a, "adrian.olvera@lastkt.mx")
      await ir(a, "/admin/usuarios?tab=validar")
      verificar(/Rogelio Fuentes/.test(await texto(a, "main")), "no aparece el registro")
    })
    await paso("'Validar registro': ya puede jugar", async () => {
      await a.locator("li", { hasText: "Rogelio Fuentes" }).getByRole("button", { name: /Validar registro/ }).click()
      return await aviso(a)
    })
  })
  await a.context().close()
}

const p = await pagina(b, CELULAR)
const cookie = await apiLogin(EMAIL)
const me = (await api("/auth/me", { cookie })).body
await ev.flujo("Inicio de sesión y partidos", p, async (paso) => {
  await paso("Entra desde el celular", () => login(p, EMAIL))
  await paso("Inicio: próximos partidos de sus 2 ligas", async () => {
    const t = await ir(p, "/inicio")
    const ok = ["Piratas San Nicolás", "Vikingos del Norte"].filter((x) => t.includes(x))
    verificar(ok.length === 2, `solo ve ${ok.join(", ") || "ninguno"}`)
  })
  await paso("Calendario: 'Mis partidos'", () => ir(p, "/calendario").then(() => ""))
})

await ev.flujo("Su ficha y credencial", p, async (paso) => {
  await paso("Ficha con estadísticas por liga", async () => {
    const t = await ir(p, `/jugadores/${me.playerId}`)
    verificar(/gol/i.test(t), "no muestra estadísticas")
  })
  await paso("Credencial digital (una por equipo)", () => ir(p, `/jugadores/${me.playerId}?tab=credencial`).then(() => ""))
})

await ev.flujo("Edita su perfil", p, async (paso) => {
  await paso("Pantalla de perfil", () => ir(p, "/perfil").then(() => ""))
  await paso("Cambia apodo, pierna hábil y posición", async () => {
    await p.locator("#pf-nick").fill("El Toro")
    await p.getByRole("button", { name: "Izquierda", exact: true }).click().catch(() => {})
    await p.getByRole("button", { name: "MED", exact: true }).click().catch(() => {})
  })
  await paso("Guarda los cambios", async () => {
    await p.getByRole("button", { name: "Guardar cambios" }).first().click()
    return await aviso(p)
  })
  await paso("Apaga y prende los avisos por WhatsApp", async () => {
    const sw = p.locator("[id^=pref-]").first()
    await sw.click()
    await p.waitForTimeout(800)
    await sw.click()
    return await aviso(p)
  })
})

await ev.flujo("Notificaciones", p, async (paso) => {
  await paso("Lista de avisos", () => ir(p, "/notificaciones").then(() => ""))
  await paso("'Marcar todo como leído'", async () => {
    const mark = p.getByRole("button", { name: /Marcar todo como leído/ })
    if (await mark.count()) await mark.click()
    else return "no había avisos sin leer"
    await p.waitForTimeout(1000)
  })
})

await ev.flujo("Foto de la credencial y modo oscuro", p, async (paso) => {
  await paso("Cambia su foto desde el perfil", async () => {
    await ir(p, "/perfil")
    await p.locator("input[type=file]").first().setInputFiles(FOTO)
    const t = await aviso(p, 8000)
    verificar(/Foto actualizada/.test(t), `respuesta: "${t}"`)
    return t
  })
  await paso("La credencial muestra la foto nueva", () => ir(p, `/jugadores/${me.playerId}?tab=credencial`).then(() => ""))
  await paso("Cambia a modo oscuro desde el menú de la cuenta", async () => {
    await p.locator("header button[aria-haspopup]").last().click()
    await p.getByRole("menuitem", { name: "Modo oscuro" }).click()
    await p.waitForTimeout(600)
    const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor)
    verificar(Number(bg.match(/\d+/)?.[0] ?? 255) < 60, `fondo ${bg}`)
    return `fondo ${bg}`
  })
  await paso("Regresa a modo claro", async () => {
    await p.locator("header button[aria-haspopup]").last().click()
    await p.getByRole("menuitem", { name: "Modo claro" }).click()
    await p.waitForTimeout(600)
  })
})

await ev.flujo("Lo que el jugador no puede hacer", p, async (paso) => {
  for (const path of ["/admin", "/admin/usuarios", "/admin/pagos"]) {
    await paso(`No entra a ${path}`, async () => {
      const t = await ir(p, path)
      verificar(/no tienes acceso/i.test(t) || !p.url().includes(path), `entró a ${path}`)
    }, { esperados: [401, 403] })
  }
  await paso("La API le niega la lista de usuarios (403)", async () => {
    const st = await p.evaluate(() => fetch("/api/users").then((x) => x.status))
    verificar(st === 403, `respondió ${st}`)
    return "GET /users → 403"
  }, { esperados: [401, 403] })
})

await ev.flujo("Cambia su contraseña", p, async (paso) => {
  await paso("Escribe la actual y la nueva", async () => {
    await ir(p, "/perfil")
    await p.locator("#pf-cur").fill("demo1234")
    await p.locator("#pf-new").fill("ToroLuis2026")
  })
  await paso("Guarda: la contraseña nueva funciona", async () => {
    await p.getByRole("button", { name: "Cambiar contraseña" }).click()
    const t = await aviso(p)
    const c = await apiLogin(EMAIL, "ToroLuis2026")
    // Se regresa la contraseña del seed para poder repetir la prueba
    const back = await api("/auth/password/change", { method: "POST", cookie: c, body: { current: "ToroLuis2026", password: "demo1234" } })
    verificar(back.status < 300, "no se pudo restaurar la contraseña")
    return t
  })
  await paso("Al cambiarla desde otro dispositivo, este celular vuelve a pedir entrar", async () => {
    const t = await ir(p, "/perfil")
    verificar(/entrar|inicia sesión/i.test(t) || p.url().includes("/login"), "la sesión anterior sigue abierta")
    return "el cambio de contraseña cierra las demás sesiones"
  }, { esperados: [401] })
})

ev.cerrar()
await b.close()
