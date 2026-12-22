// Delegado: auxiliar del DT en un equipo. Invitación, registro y lo que puede y no puede hacer.
import { api, apiLogin, aviso, browser, CELULAR, ESCRITORIO, evidencia, ir, login, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = "rosa.delgado@lastkt.mx"
const ev = evidencia("delegado", { titulo: "Delegado", cuenta: `${EMAIL} (Rosa Delgado, delegada de Titanes Mitras, creada en la prueba)`, dispositivo: "Celular (390 px); la invitación en escritorio" })
const b = await browser()
const adminC = await apiLogin("adrian.olvera@lastkt.mx")
const dtC = await apiLogin("jorge.medina@lastkt.mx")
const dtMe = (await api("/auth/me", { cookie: dtC })).body
let titanes
for (const id of dtMe.teamIds) {
  const t = (await api(`/teams/${id}`, { cookie: dtC })).body
  if (t.name === "Titanes Mitras") titanes = t
}

let code = ""
{
  const a = await pagina(b, ESCRITORIO)
  await ev.flujo("Invitación del delegado", a, async (paso) => {
    await paso("El admin abre 'Invitar usuario': debería poder elegir 'Delegado'", async () => {
      await login(a, "adrian.olvera@lastkt.mx")
      await ir(a, "/admin/usuarios")
      await a.getByRole("button", { name: /Invitar usuario/ }).first().click()
      verificar(await a.locator("[role=dialog]").getByRole("button", { name: "Delegado", exact: true }).count(), "HALLAZGO: no hay forma de invitar a un delegado desde la app. El admin solo ofrece Administrador, Árbitro, Capturista y DT, y el DT solo invita jugadores; la API sí acepta el rol 'delegado'")
    }, { continuar: true })
    await paso("Preparación (API): se crea la invitación de delegado para Titanes Mitras", async () => {
      await a.keyboard.press("Escape")
      const r = await api("/invites", { method: "POST", cookie: adminC, body: { name: "Rosa Delgado Ibarra", contact: EMAIL, role: "delegado", teamId: titanes.id } })
      verificar(r.status === 201, `respondió ${r.status}: ${JSON.stringify(r.body).slice(0, 120)}`)
      code = r.body.code
      await ir(a, "/admin/usuarios?tab=invitaciones")
      return `código ${code}`
    })
  })
  await a.context().close()
}

const p = await pagina(b, CELULAR)
await ev.flujo("Registro con el código", p, async (paso) => {
  await paso(`Escribe el código ${code}`, async () => {
    await ir(p, "/registro")
    await p.locator("#reg-code").fill(code)
    await p.locator("form button[type=submit]").click()
    await p.waitForTimeout(1500)
    verificar(/delegado/i.test(await texto(p, "main")), "no lo reconoce como delegado")
  })
  await paso("Llena sus datos y acepta el aviso de privacidad", async () => {
    await p.locator("#reg-name").fill("Rosa Delgado Ibarra")
    await p.locator("#reg-email").fill(EMAIL)
    await p.locator("#reg-phone").fill("8125550011")
    await p.locator("#reg-pass").fill("Delegada2026")
    await p.getByRole("checkbox").check()
  })
  await paso("Crea su cuenta: entra como delegada", async () => {
    await p.getByRole("button", { name: "Crear mi cuenta" }).click()
    await p.waitForURL(/\/inicio/, { timeout: 15000 })
    await p.waitForLoadState("networkidle")
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    verificar(me.activeRole === "delegado" && me.teamIds.includes(titanes.id), `rol ${me.activeRole}, equipos ${me.teamIds.length}`)
    return `rol: ${me.activeRole}`
  })
})

await ev.flujo(`Gestiona ${titanes.name}`, p, async (paso) => {
  await paso("Inicio: su equipo, pendientes y suspendidos", () => ir(p, "/inicio").then(() => ""))
  await paso("Plantel con botones de gestión", async () => {
    await ir(p, `/equipos/${titanes.id}?tab=plantel`)
    verificar(await p.getByRole("button", { name: /Agregar jugador/ }).count(), "no puede gestionar el plantel")
  })
  await paso("Marca lesionado a un jugador y lo da de alta", async () => {
    await p.getByRole("button", { name: /^Marcar lesionado a / }).first().click()
    await p.waitForTimeout(1200)
    await p.getByRole("button", { name: /^Dar de alta a / }).first().click()
    await p.waitForTimeout(1200)
  })
  await paso("Invita a un jugador nuevo", async () => {
    await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
    await p.getByRole("button", { name: "Jugador nuevo" }).click()
    await p.locator("#ap-num").fill("30")
    await p.locator("#ap-name").fill("Mauricio Ibarra Lozano")
    await p.locator("#ap-contact").fill("8125550022")
    await p.getByRole("button", { name: /Enviar invitación/ }).click()
    await p.waitForTimeout(1500)
    verificar(/\b[A-Z]{2,4}-\d{3,5}\b/.test(await texto(p, "[role=dialog]")), "HALLAZGO: la pantalla le ofrece 'Jugador nuevo' al delegado, pero la API responde 403 ('Solo puedes invitar jugadores a tu equipo'): solo el DT puede invitar")
  }, { continuar: true, esperados: [403] })
  await p.keyboard.press("Escape").catch(() => {})
  await paso("Guarda la alineación del próximo partido", async () => {
    await ir(p, `/equipos/${titanes.id}?tab=alineacion`)
    const players = p.locator("ul button[aria-pressed]")
    for (let i = 0; (await p.locator("ul button[aria-pressed=true]").count()) < 7 && i < (await players.count()); i++) {
      const btn = players.nth(i)
      if ((await btn.isEnabled()) && (await btn.getAttribute("aria-pressed")) === "false") await btn.click()
    }
    await p.getByRole("button", { name: /Guardar alineación/ }).click()
    return await aviso(p)
  })
  await paso("Estado de cuenta del equipo", async () => {
    const t = await ir(p, `/equipos/${titanes.id}?tab=pagos`)
    verificar(/\$/.test(t), "no muestra montos")
  })
})

await ev.flujo("Lo que el delegado no puede hacer", p, async (paso) => {
  const piratas = dtMe.teamIds.find((id) => id !== titanes.id)
  await paso("Otro equipo del mismo DT: sin botones de gestión", async () => {
    await ir(p, `/equipos/${piratas}?tab=plantel`)
    verificar((await p.getByRole("button", { name: /Agregar jugador/ }).count()) === 0, "puede gestionar un equipo que no es suyo")
  })
  await paso("La API le niega editar ese equipo (403)", async () => {
    const st = await p.evaluate((id) => fetch(`/api/teams/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Cambio no permitido" }) }).then((r) => r.status), piratas)
    verificar(st === 403, `respondió ${st}`)
    return "PATCH /teams → 403"
  }, { esperados: [403] })
  await paso("No entra a la administración", async () => {
    const t = await ir(p, "/admin")
    verificar(/no tienes acceso/i.test(t) || !p.url().includes("/admin"), "entró a /admin")
  }, { esperados: [403] })
})

await ev.flujo("Avisos y perfil", p, async (paso) => {
  await paso("Notificaciones", () => ir(p, "/notificaciones").then(() => ""))
  await paso("Perfil", () => ir(p, "/perfil").then(() => ""))
})
ev.cerrar()
await b.close()
