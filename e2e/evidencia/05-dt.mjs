// Director técnico desde el celular: sus equipos, plantel, invitaciones, alineación y estado de cuenta.
import { writeFileSync } from "node:fs"
import { api, apiLogin, aviso, browser, CELULAR, evidencia, ir, login, OUT, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = "jorge.medina@lastkt.mx"
const ev = evidencia("dt", { titulo: "Director técnico", cuenta: `${EMAIL} (Jorge Medina Cavazos, DT de 3 equipos)`, dispositivo: "Celular (390 px)" })
const b = await browser()
const p = await pagina(b, CELULAR)
const cookie = await apiLogin(EMAIL)
const me = (await api("/auth/me", { cookie })).body
const teams = []
for (const id of me.teamIds) teams.push((await api(`/teams/${id}`, { cookie })).body)
const titanes = teams.find((t) => t.name === "Titanes Mitras")
const piratas = teams.find((t) => t.name === "Piratas San Nicolás")
verificar(titanes && piratas, "faltan equipos del DT en el seed")

await ev.flujo("Inicio de sesión y selector de equipos", p, async (paso) => {
  await paso("Entra desde el celular", () => login(p, EMAIL))
  await paso("Inicio: sus 3 equipos, próximo partido y suspendidos", async () => {
    await ir(p, "/inicio")
    const chips = await p.getByRole("group", { name: "Tus equipos" }).getByRole("button").count()
    verificar(chips === 3, `selector con ${chips} equipos`)
    return `${chips} equipos: ${teams.map((t) => t.name).join(", ")}`
  })
  await paso("Cambia a Titanes Mitras en el selector", async () => {
    await p.getByRole("group", { name: "Tus equipos" }).getByRole("button", { name: /Titanes Mitras/ }).click()
    await p.waitForLoadState("networkidle")
  })
  await paso("Calendario: 'Mis partidos'", () => ir(p, "/calendario").then(() => ""))
})

await ev.flujo(`Plantel de ${titanes.name}`, p, async (paso) => {
  await paso("Plantel por posición", () => ir(p, `/equipos/${titanes.id}?tab=plantel`).then(() => ""))
  await paso("Marca lesionado a un jugador", async () => {
    await p.getByRole("button", { name: /^Marcar lesionado a / }).first().click()
    await p.waitForTimeout(1500)
    const n = (await api(`/teams/${titanes.id}`, { cookie })).body.roster.filter((r) => r.status === "lesionado").length
    verificar(n > 0, "no quedó lesionado")
    return `${n} lesionado(s)`
  })
  await paso("Lo da de alta (recuperado)", async () => {
    await p.getByRole("button", { name: /^Dar de alta a / }).first().click()
    await p.waitForTimeout(1500)
  })
  await paso("Nombra capitán a otro jugador", async () => {
    const btn = p.getByRole("button", { name: /^Hacer capitán a / }).nth(1)
    const who = ((await btn.getAttribute("aria-label")) ?? "").replace("Hacer capitán a ", "")
    await btn.click()
    await p.waitForTimeout(1200)
    return who
  })
  await paso("Partidos del equipo", () => ir(p, `/equipos/${titanes.id}?tab=partidos`).then(() => ""))
})

let code = ""
await ev.flujo("Invita a un jugador nuevo (sin cuenta)", p, async (paso) => {
  await paso("'Agregar jugador' → 'Jugador nuevo'", async () => {
    await ir(p, `/equipos/${piratas.id}?tab=plantel`)
    await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
    await p.getByRole("button", { name: "Jugador nuevo" }).click()
  })
  await paso("Dorsal, nombre y WhatsApp del jugador", async () => {
    await p.locator("#ap-num").fill("23")
    await p.locator("#ap-name").fill("Rogelio Fuentes Garza")
    await p.locator("#ap-contact").fill("8127771234")
  })
  await paso("Envía la invitación: código y enlace para compartir por WhatsApp", async () => {
    await p.getByRole("button", { name: /Enviar invitación/ }).click()
    await p.waitForTimeout(1500)
    const t = await texto(p, "[role=dialog]")
    code = t.match(/\b[A-Z]{2,4}-\d{3,5}\b/)?.[0] ?? ""
    verificar(code, "no muestra el código")
    writeFileSync(`${OUT}/compartido.json`, JSON.stringify({ codigoJugador: code, equipo: piratas.name }))
    return `código ${code}`
  })
  await p.keyboard.press("Escape").catch(() => {})
})

// Jugador con cuenta de otra liga que no juega en la liga de Titanes Mitras (domingo 2da fuerza)
const league = (await api("/leagues")).body.find((l) => l.name === "Liga domingo 2da fuerza")
const d = (await api(`/leagues/${league.id}`)).body
const season = d.currentSeason ?? d.seasons[0]
const inLeague = new Set()
for (const st of (await api(`/seasons/${season.id}`)).body.teams) for (const r of (await api(`/season-teams/${st.id}/roster`)).body) inLeague.add(r.playerId)
const cand = (await api("/players?q=Kevin", { cookie })).body.find((x) => !inLeague.has(x.id))
await ev.flujo("Agrega a un jugador que ya tiene cuenta (juega en otra liga)", p, async (paso) => {
  await paso("'Agregar jugador' → 'Ya tiene cuenta'", async () => {
    await ir(p, `/equipos/${titanes.id}?tab=plantel`)
    await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
    await p.getByRole("button", { name: "Ya tiene cuenta" }).click()
  })
  await paso(`Dorsal 27 y busca a ${cand.name} (juega en ${cand.teams.join(", ")})`, async () => {
    await p.locator("#ap-num").fill("27")
    await p.locator("#ap-q").fill(cand.name)
    await p.waitForTimeout(1500)
  })
  await paso("Lo agrega al plantel", async () => {
    await p.locator("[role=dialog]").getByRole("button", { name: "Agregar" }).first().click()
    const t = await aviso(p)
    verificar(/se unió/i.test(t), `respuesta: "${t}"`)
    return t
  })
  const other = (await api(`/seasons/${season.id}`)).body.teams.find((t) => t.name !== titanes.name)
  const busy = (await api(`/season-teams/${other.id}/roster`)).body[0]
  await paso(`Intenta agregar a ${busy.name}, que ya juega en ${other.name} (misma liga): la app lo impide`, async () => {
    await p.keyboard.press("Escape").catch(() => {})
    await p.getByRole("button", { name: /Agregar jugador/ }).first().click()
    await p.getByRole("button", { name: "Ya tiene cuenta" }).click()
    await p.locator("#ap-num").fill("28")
    await p.locator("#ap-q").fill(busy.name)
    await p.waitForTimeout(1500)
    // Puede haber homónimos: se elige la fila que dice "Juega en <equipo de esta liga>"
    const row = p.locator("[role=dialog]").locator("li, div").filter({ hasText: "Juega en" }).filter({ hasText: other.name }).filter({ has: p.getByRole("button", { name: "Agregar" }) })
    await row.last().getByRole("button", { name: "Agregar" }).click()
    const t = await aviso(p)
    verificar(/ya est|inscrito/i.test(t), `respuesta: "${t}"`)
    return t
  }, { esperados: [400, 409, 422] })
  await p.keyboard.press("Escape").catch(() => {})
})

await ev.flujo("Da de baja a un jugador", p, async (paso) => {
  let before = 0
  await paso("Plantel antes de la baja", async () => {
    await ir(p, `/equipos/${titanes.id}?tab=plantel`)
    before = await p.getByRole("button", { name: /Dar de baja a/ }).count()
    return `${before} jugadores`
  })
  await paso("'Dar de baja' y confirma (diálogo del navegador)", async () => {
    await p.getByRole("button", { name: /Dar de baja a/ }).last().click()
    await p.waitForTimeout(1500)
    const after = await p.getByRole("button", { name: /Dar de baja a/ }).count()
    verificar(after < before, "no se dio de baja")
    return `${before} → ${after} jugadores (observación: usa el diálogo nativo del navegador)`
  })
})

await ev.flujo(`Alineación del próximo partido (${titanes.name})`, p, async (paso) => {
  await paso("Pestaña Alineación", () => ir(p, `/equipos/${titanes.id}?tab=alineacion`).then(() => ""))
  await paso("Elige la formación", async () => {
    await p.locator("main [role=combobox]").first().click()
    const opt = p.getByRole("option").nth(1)
    const name = (await opt.innerText()).trim()
    await opt.click()
    return name
  })
  await paso("Elige 7 titulares", async () => {
    const players = p.locator("ul button[aria-pressed]")
    for (let i = 0; (await p.locator("ul button[aria-pressed=true]").count()) < 7 && i < (await players.count()); i++) {
      const btn = players.nth(i)
      if ((await btn.isEnabled()) && (await btn.getAttribute("aria-pressed")) === "false") await btn.click()
    }
    return `${await p.locator("ul button[aria-pressed=true]").count()} titulares`
  })
  await paso("Guarda la alineación (el árbitro la ve en el pase de lista)", async () => {
    await p.getByRole("button", { name: /Guardar alineación/ }).click()
    return await aviso(p)
  })
})

await ev.flujo(`Estado de cuenta de ${piratas.name}`, p, async (paso) => {
  await paso("Pestaña Pagos: cargos, pagos y saldo", async () => {
    const t = await ir(p, `/equipos/${piratas.id}?tab=pagos`)
    verificar(/\$/.test(t), "no muestra montos")
  })
})

await ev.flujo("Lo que el DT no puede hacer", p, async (paso) => {
  const fem = (await api("/leagues")).body.find((l) => l.name === "Liga sábado femenil")
  const fd = (await api(`/leagues/${fem.id}`)).body
  const foreign = (await api(`/seasons/${(fd.currentSeason ?? fd.seasons[0]).id}`)).body.teams[0]
  await paso(`Equipo ajeno (${foreign.name}): sin botones de gestión`, async () => {
    await ir(p, `/equipos/${foreign.teamId}?tab=plantel`)
    verificar((await p.getByRole("button", { name: /Agregar jugador/ }).count()) === 0, "puede agregar jugadores a un equipo ajeno")
  })
  await paso("La API le niega editar el equipo ajeno (403)", async () => {
    const st = await p.evaluate((id) => fetch(`/api/teams/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Hackeado" }) }).then((r) => r.status), foreign.teamId)
    verificar(st === 403, `respondió ${st}`)
    return "PATCH /teams → 403"
  }, { esperados: [403] })
  await paso("No entra a la administración", async () => {
    const t = await ir(p, "/admin/pagos")
    verificar(/no tienes acceso/i.test(t) || !p.url().includes("/admin"), "entró a /admin/pagos")
  }, { esperados: [403] })
})

await ev.flujo("Avisos y perfil", p, async (paso) => {
  await paso("Notificaciones", () => ir(p, "/notificaciones").then(() => ""))
  await paso("Perfil", () => ir(p, "/perfil").then(() => ""))
})

ev.cerrar()
await b.close()
