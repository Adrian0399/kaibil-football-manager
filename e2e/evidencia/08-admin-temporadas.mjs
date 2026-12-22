// Administrador, segunda parte (se agrega a su documento): liguilla al mejor de 3 hasta el campeón,
// cierre de temporada, cancelar y reprogramar partidos, cambiar árbitro, reglas, DT de un equipo,
// validar desde el plantel y sedes (editar, fotos, canchas).
import { api, apiLogin, aviso, browser, ESCRITORIO, evidencia, fotoPrueba, HOY, ir, jugarPorAPI, login, pagina, subir, texto, verificar } from "./lib.mjs"

const EMAIL = "adrian.olvera@lastkt.mx"
const ev = evidencia("admin", { titulo: "Administrador", cuenta: "" }, { anexar: true })
const b = await browser()
const p = await pagina(b, ESCRITORIO)
const cookie = await apiLogin(EMAIL)
const FOTO = await fotoPrueba(b)
await login(p, EMAIL)
const leagues = (await api("/leagues")).body
const byName = (n) => leagues.find((l) => l.name === n)
const seasonOf = async (l) => {
  const d = (await api(`/leagues/${l.id}`)).body
  return (await api(`/seasons/${(d.currentSeason ?? d.seasons.at(-1)).id}`, { cookie })).body
}
const bracket = async (sid) => (await api(`/seasons/${sid}/playoffs`, { cookie })).body
const openGames = (bk) => bk.phases.flatMap((ph) => ph.series.flatMap((x) => x.games.filter((g) => !["validado", "forfeit", "cancelado"].includes(g.status)).map((g) => ({ ...g, x }))))
const avanzar = async () => {
  await p.getByRole("button", { name: /Avanzar liguilla/ }).click()
  return await aviso(p)
}

// ---------------------------------------------------------------- liguilla completa al mejor de 3
const L = byName("Liga sábado 3ra fuerza")
let season = await seasonOf(L)
await ev.flujo(`Liguilla al mejor de 3 hasta el campeón y cierre (${L.name})`, p, async (paso) => {
  await paso("Preparación (API): la liguilla de esta liga se juega al mejor de 3", async () => {
    const config = { ...season.config, playoffs: { ...season.config.playoffs, series: "mejor_de_3" } }
    const r = await api(`/seasons/${season.id}`, { method: "PATCH", cookie, body: { config } })
    verificar(r.status < 300, `respondió ${r.status}`)
    await ir(p, `/ligas/${L.id}?tab=reglas`)
    verificar(/mejor de 3/i.test(await texto(p, "main")), "las reglas no dicen 'al mejor de 3'")
    return `clasifican ${season.config.playoffs.qualified}`
  })
  await paso("Preparación (API): se juegan los partidos pendientes de la fase regular", async () => {
    const rounds = (await api(`/seasons/${season.id}/rounds`)).body.filter((r) => r.phase === "regular")
    const pending = rounds.flatMap((r) => r.matches).filter((m) => !["validado", "forfeit", "cancelado"].includes(m.status))
    let n = 0
    for (const m of pending) {
      if (m.status === "suspendido") await api(`/matches/${m.id}/status`, { method: "POST", cookie, body: { status: "cancelado", reason: "Preparación de la prueba" } })
      else await jugarPorAPI(cookie, m.id, (n % 3) + 1, n % 2)
      n++
    }
    await ir(p, `/ligas/${L.id}?tab=tabla`)
    return `${n} partidos cerrados; tabla final de la fase regular`
  })
  await paso("Pestaña Temporada: 'Generar liguilla'", async () => {
    await ir(p, `/ligas/${L.id}?tab=temporada`)
    await p.getByRole("button", { name: /Generar liguilla/ }).click()
    const t = await aviso(p)
    verificar(/Liguilla generada/.test(t), `respuesta: "${t}"`)
    return t
  })
  await paso("Cuadro de liguilla: series al mejor de 3, juego 1 por programar", () => ir(p, `/ligas/${L.id}?tab=liguilla`).then(() => ""))
  let g1 = openGames(await bracket(season.id))[0]
  await paso(`Programa el juego 1 de ${g1.x.better.name} vs ${g1.x.worse.name}: fecha, hora, cancha y árbitro`, async () => {
    await ir(p, `/partidos/${g1.id}`)
    await p.getByRole("button", { name: /Reprogramar o asignar árbitro|Programar/ }).first().click()
    await p.locator("#r-date").fill("2027-01-09")
    await p.locator("#r-time").fill("17:00")
    await p.locator("[role=dialog] [role=combobox]").first().click()
    await p.getByRole("option").first().click()
    await p.locator("[role=dialog] [role=combobox]").nth(1).click()
    await p.getByRole("option").nth(1).click()
    if (await p.locator("#r-reason").count()) await p.locator("#r-reason").fill("Programación de liguilla")
    await p.getByRole("button", { name: "Guardar", exact: true }).click()
    const t = await aviso(p)
    const m = (await api(`/matches/${g1.id}`)).body
    verificar(m.date === "2027-01-09", `quedó ${m.date}`)
    await p.keyboard.press("Escape").catch(() => {})
    return t
  })
  await paso("El admin captura el juego 1 (captura rápida): gana el mejor sembrado 2-1", async () => {
    await ir(p, `/partidos/${g1.id}/arbitro`)
    await p.getByRole("tab", { name: /Captura rápida/ }).click()
    const roll = p.locator("ul button[aria-pressed]:not([disabled])")
    for (let i = 0, n = await roll.count(); i < n; i++) await roll.nth(i).click()
    // Gana el mejor sembrado; los goles del local van en la primera cuadrícula
    const betterHome = g1.homeId === g1.x.better.id
    const [w, l] = [g1.x.better.name, g1.x.worse.name]
    for (let i = 0; i < 2; i++) await p.getByRole("button", { name: `Sumar gol a ${w}` }).click()
    await p.getByRole("button", { name: `Sumar gol a ${l}` }).click()
    const grids = p.locator(".grid.grid-cols-5")
    const [wg, lg] = betterHome ? [0, 1] : [1, 0]
    for (const [g, n] of [[wg, 0], [wg, 1], [lg, 0]]) await grids.nth(g).locator("button").nth(n).click()
    await p.getByRole("button", { name: /Guardar resultado/ }).click()
    await p.waitForTimeout(1500)
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(1500)
    const m = (await api(`/matches/${g1.id}`)).body
    verificar(m.status === "validado", `quedó ${m.status}`)
    return `${m.homeGoals}-${m.awayGoals}`
  })
  await paso("Preparación (API): en el juego 2 gana el peor sembrado (serie 1-1); el resto de los juegos 1 los gana el mejor sembrado", async () => {
    for (const g of openGames(await bracket(season.id))) await jugarPorAPI(cookie, g.id, g.homeId === g.x.better.id ? 2 : 0, g.homeId === g.x.better.id ? 0 : 1)
    await ir(p, `/ligas/${L.id}?tab=temporada`)
    let created = await avanzar()
    for (const g of openGames(await bracket(season.id))) {
      const betterHome = g.homeId === g.x.better.id
      const worseWins = g.x.id === g1.x.id
      await jugarPorAPI(cookie, g.id, worseWins ? (betterHome ? 0 : 3) : betterHome ? 2 : 0, worseWins ? (betterHome ? 3 : 0) : betterHome ? 0 : 1)
    }
    return created
  })
  await paso("'Avanzar liguilla': la serie empatada 1-1 crea el juego 3", async () => {
    await ir(p, `/ligas/${L.id}?tab=temporada`)
    const t = await avanzar()
    const bk = await bracket(season.id)
    const s1 = bk.phases.flatMap((ph) => ph.series).find((x) => x.id === g1.x.id)
    verificar(s1.games.length === 3, `la serie tiene ${s1.games.length} juegos`)
    return t
  })
  await paso("Cuadro con la serie 1-1 y el juego 3 pendiente", () => ir(p, `/ligas/${L.id}?tab=liguilla`).then(() => ""))
  await paso("Preparación (API): se juegan los juegos que faltan hasta la final (gana el mejor sembrado)", async () => {
    let guard = 0
    for (;;) {
      const bk = await bracket(season.id)
      if (bk.champion || guard++ > 12) break
      const open = openGames(bk)
      for (const g of open) await jugarPorAPI(cookie, g.id, g.homeId === g.x.better.id ? 2 : 0, g.homeId === g.x.better.id ? 0 : 1)
      const r = await api(`/seasons/${season.id}/playoffs/advance`, { method: "POST", cookie })
      if (r.body?.done) break
    }
    await ir(p, `/ligas/${L.id}?tab=liguilla`)
    const bk = await bracket(season.id)
    verificar(bk.champion, "no hay campeón")
    return `campeón: ${bk.champion.name}`
  })
  await paso("'Cerrar temporada': queda cerrada con su campeón", async () => {
    await ir(p, `/ligas/${L.id}?tab=temporada`)
    await p.getByRole("button", { name: /Cerrar temporada/ }).click()
    const t = await aviso(p)
    season = await seasonOf(L)
    verificar(season.status === "cerrada", `quedó ${season.status}`)
    return t
  })
  await paso("Liga cerrada: campeón en la liguilla", () => ir(p, `/ligas/${L.id}?tab=liguilla`).then(() => ""))
  await paso("La portada muestra al campeón", async () => {
    const champ = (await bracket(season.id)).champion.name
    const t = await ir(p, "/")
    verificar(t.includes(champ), `no aparece ${champ}`)
    return champ
  })
})

// ---------------------------------------------------------------- partidos
const upcoming = (await api(`/matches?from=${HOY}&to=2027-02-15&status=programado`)).body.filter((m) => m.date > HOY)
const toCancel = upcoming.find((m) => m.league === "Liga sábado 2da fuerza")
await ev.flujo(`Cancelar un partido (${toCancel.home.name} vs ${toCancel.away.name})`, p, async (paso) => {
  await paso("Abre 'Suspender o cancelar' y escribe el motivo", async () => {
    await ir(p, `/partidos/${toCancel.id}`)
    await p.getByRole("button", { name: /Suspender/ }).first().click()
    await p.locator("#s-reason").fill("Un equipo se retiró de la liga")
  })
  await paso("'Cancelar partido': queda cancelado", async () => {
    await p.getByRole("button", { name: "Cancelar partido" }).click()
    const t = await aviso(p)
    verificar((await api(`/matches/${toCancel.id}`)).body.status === "cancelado", "no quedó cancelado")
    return t
  })
})

const suspended = (await api(`/matches?from=${HOY}&to=2027-02-15&status=suspendido`)).body[0]
if (suspended) {
  await ev.flujo(`Reprogramar un partido suspendido (${suspended.home.name} vs ${suspended.away.name})`, p, async (paso) => {
    await paso("Partido suspendido por lluvia", () => ir(p, `/partidos/${suspended.id}`).then(() => ""))
    await paso("Nueva fecha, hora y cancha con motivo", async () => {
      await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
      await p.locator("#r-date").fill("2027-02-07")
      await p.locator("#r-time").fill("18:30")
      await p.locator("[role=dialog] [role=combobox]").first().click()
      await p.getByRole("option").first().click()
      await p.locator("#r-reason").fill("Reposición del partido suspendido por lluvia")
    })
    await paso("Guarda: vuelve al calendario como reprogramado", async () => {
      await p.getByRole("button", { name: "Guardar", exact: true }).click()
      const t = await aviso(p)
      const m = (await api(`/matches/${suspended.id}`)).body
      verificar(m.status === "reprogramado" && m.date === "2027-02-07", `quedó ${m.status} ${m.date}`)
      return t
    })
  })
} else ev.nota("Reprogramar un partido suspendido", "falla", "no hay partidos suspendidos (02-admin suspende uno por lluvia)")

const refMatch = upcoming.find((m) => m.league === "Liga domingo 2da fuerza" && m.id !== toCancel.id)
await ev.flujo(`Cambiar el árbitro de un partido (${refMatch.home.name} vs ${refMatch.away.name})`, p, async (paso) => {
  const before = (await api(`/matches/${refMatch.id}`, { cookie })).body.referees.find((r) => r.role === "central")
  await paso(`Árbitro actual: ${before?.name ?? "sin asignar"}`, async () => {
    await ir(p, `/partidos/${refMatch.id}`)
    await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
  })
  // Árbitros ocupados a esa misma hora (otros partidos del mismo día y hora)
  const det = (await api(`/matches/${refMatch.id}`, { cookie })).body
  const sameTime = (await api(`/matches?date=${det.date}`)).body.filter((x) => x.time === det.time && x.id !== refMatch.id)
  const busy = new Set()
  for (const x of sameTime) for (const r of (await api(`/matches/${x.id}`, { cookie })).body.referees ?? []) busy.add(r.name)
  const refs = (await api("/users?role=arbitro&limit=100", { cookie })).body.items.map((u) => u.name)
  const libre = refs.find((n) => n !== before?.name && !busy.has(n))
  const ocupado = refs.find((n) => n !== before?.name && busy.has(n))
  const elegir = async (name) => {
    await p.locator("[role=dialog] [role=combobox]").nth(1).click()
    await p.getByRole("option", { name, exact: true }).click()
    await p.locator("#r-reason").fill("El árbitro pidió cambio por compromiso familiar")
    await p.getByRole("button", { name: "Guardar", exact: true }).click()
    return await aviso(p)
  }
  if (ocupado) {
    await paso(`Intenta asignar a ${ocupado}, que pita otro partido a esa hora: la app avisa del choque`, async () => {
      const t = await elegir(ocupado)
      verificar(/otro partido/i.test(t), `respuesta: "${t}"`)
      return t
    }, { esperados: [409] })
    await p.reload({ waitUntil: "networkidle" })
    await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
  }
  await paso(`Asigna a ${libre ?? "otro árbitro"}, libre a esa hora, con motivo`, async () => {
    verificar(libre, "no hay árbitros libres a esa hora")
    const t = await elegir(libre)
    const after = (await api(`/matches/${refMatch.id}`, { cookie })).body.referees.find((r) => r.role === "central")
    verificar(after?.name === libre, `quedó ${after?.name}`)
    await p.waitForTimeout(800)
    await p.reload({ waitUntil: "networkidle" })
    return `${t}: ${after.name}`
  })
})

// ---------------------------------------------------------------- reglas
const R = byName("Liga domingo 3ra fuerza")
await ev.flujo(`Editar reglas de la temporada (${R.name})`, p, async (paso) => {
  await paso("Pestaña Reglas", () => ir(p, `/ligas/${R.id}?tab=reglas`).then(() => ""))
  await paso("Cambia a 4 amarillas para suspender y activa la tarjeta azul", async () => {
    await p.locator("#r-y").fill("4")
    await p.getByRole("switch", { name: /Tarjeta azul/ }).click()
  })
  await paso("'Guardar reglas': la tabla se recalcula", async () => {
    await p.getByRole("button", { name: "Guardar reglas" }).click()
    const t = await aviso(p)
    const s = await seasonOf(R)
    verificar(s.config.discipline.yellowsForSuspension === 4 && s.config.discipline.blueCard.enabled, "no se guardaron")
    return t
  })
})

// ---------------------------------------------------------------- DT de un equipo (y usuario con dos roles)
const luis = (await api("/users?q=Luis%20%C3%81ngel%20Ram%C3%ADrez&limit=5", { cookie })).body.items.find((u) => u.email === "luis.angel@lastkt.mx")
let torosTeam
for (const l of leagues) {
  const d = (await api(`/leagues/${l.id}`)).body
  for (const ss of d.seasons ?? []) {
    const t = (await api(`/seasons/${ss.id}`)).body.teams?.find((x) => x.name === "Toros Mitras")
    if (t) torosTeam = { id: t.teamId }
  }
  if (torosTeam) break
}
await ev.flujo("Asignar el DT de un equipo", p, async (paso) => {
  await paso("Equipos: abre 'Editar' de Toros Mitras", async () => {
    await ir(p, "/admin/equipos")
    await p.getByLabel("Buscar equipo").fill("Toros Mitras")
    await p.waitForTimeout(800)
    await p.getByRole("button", { name: /Editar/ }).first().click()
  })
  await paso(`El selector de DT debería ofrecer a ${luis.name} (cuenta activa)`, async () => {
    await p.locator("[role=dialog] [role=combobox]").first().click()
    await p.waitForTimeout(500)
    const n = await p.getByRole("option", { name: luis.name }).count()
    const total = await p.getByRole("option").count()
    await p.keyboard.press("Escape")
    verificar(n > 0, `HALLAZGO: el selector solo ofrece ${total} cuentas (las primeras 100 por orden alfabético de más de 3,000), sin buscador: no aparece ${luis.name}, así que no se le puede asignar desde la app`)
  }, { continuar: true })
  await paso(`Preparación (API): se asigna a ${luis.name} como DT de Toros Mitras (queda con dos roles)`, async () => {
    const teamId = torosTeam.id
    const r = await api(`/teams/${teamId}/staff`, { method: "PUT", cookie, body: { userId: luis.id, role: "dt" } })
    verificar(r.status < 300, `respondió ${r.status}: ${JSON.stringify(r.body).slice(0, 120)}`)
    await ir(p, `/equipos/${teamId}`)
  })
})

// ---------------------------------------------------------------- validar desde el plantel
{
  const dtC = await apiLogin("jorge.medina@lastkt.mx")
  const dtMe = (await api("/auth/me", { cookie: dtC })).body
  const piratas = dtMe.teamIds[0]
  let name = "Emilio Cárdenas Ruiz"
  await ev.flujo("Validar a un jugador desde el plantel del equipo", p, async (paso) => {
    await paso(`Preparación (API): el DT invita a ${name} y él se registra con foto`, async () => {
      const inv = await api("/invites", { method: "POST", cookie: dtC, body: { name, contact: "8124440033", role: "jugador", teamId: piratas, number: 31, position: "MED" } })
      verificar(inv.status === 201, `invitación ${inv.status}`)
      const up = await subir(`/invites/${inv.body.code}/photo`, FOTO)
      verificar(up.status < 300, `foto ${up.status}`)
      const acc = await api(`/invites/${inv.body.code}/accept`, { method: "POST", body: { name, email: "emilio.cardenas@correo.mx", phone: "8124440033", password: "Emilio2026!", birthDate: "1998-07-02", photoId: up.body.id, acceptPrivacy: true } })
      verificar(acc.status < 300, `registro ${acc.status}: ${JSON.stringify(acc.body).slice(0, 120)}`)
    })
    await paso("Plantel del equipo: el jugador aparece pendiente con botón 'Validar'", async () => {
      await ir(p, `/equipos/${piratas}?tab=plantel`)
      verificar(await p.getByRole("button", { name: `Validar a ${name}` }).count(), "no aparece el botón de validar")
    })
    await paso("Lo valida: ya puede jugar", async () => {
      await p.getByRole("button", { name: `Validar a ${name}` }).click()
      return await aviso(p)
    })
  })
}

// ---------------------------------------------------------------- sedes
await ev.flujo("Sedes: editar, galería y canchas", p, async (paso) => {
  const card = () => p.locator("section, article, li, div").filter({ hasText: "Unidad Deportiva Escobedo" }).filter({ has: p.getByRole("button", { name: /Editar sede/ }) }).last()
  await paso("Edita la sede: nuevo horario", async () => {
    await ir(p, "/sedes")
    await card().getByRole("button", { name: /Editar sede/ }).click()
    await p.locator("#v-hours").fill("Lun a dom 6:00 a 23:30")
    await p.getByRole("button", { name: "Guardar sede" }).click()
    return await aviso(p)
  })
  await paso("Sube una foto a la galería", async () => {
    await card().locator("input[type=file]").setInputFiles(FOTO)
    await p.waitForTimeout(2500)
    verificar(await card().getByRole("button", { name: "Quitar foto" }).count(), "no apareció la foto")
  })
  await paso("Quita la foto", async () => {
    await card().getByRole("button", { name: "Quitar foto" }).first().click({ force: true })
    await p.waitForTimeout(1500)
  })
  await paso("Edita la cancha: sin luz", async () => {
    await card().getByRole("button", { name: /^Editar Cancha A/ }).click()
    const lights = p.locator("[role=dialog]").getByText(/Luz|Iluminaci/).first()
    if (await lights.count()) await lights.click()
    await p.getByRole("button", { name: "Guardar cancha" }).click()
    return await aviso(p)
  })
  await paso("Borra la cancha", async () => {
    await card().getByRole("button", { name: /^Editar Cancha A/ }).click()
    await p.locator("[role=dialog]").getByRole("button", { name: /Borrar/ }).click()
    return await aviso(p)
  })
})

ev.cerrar()
await b.close()
