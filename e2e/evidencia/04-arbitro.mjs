// Árbitro desde el celular: partido en vivo (con tiempo real), deshacer, penales en liguilla,
// captura rápida, no presentación y permisos.
import { api, apiLogin, aviso, browser, CELULAR, ESCRITORIO, evidencia, HOY, ir, login, pagina, texto, verificar, WEB } from "./lib.mjs"

const adminC = await apiLogin("adrian.olvera@lastkt.mx")
const users = (await api("/users?role=arbitro&limit=100", { cookie: adminC })).body.items
const refOf = async (m) => {
  const r = (await api(`/matches/${m.id}`, { cookie: adminC })).body.referees.find((x) => x.role === "central")
  return { ...r, email: users.find((u) => u.id === r.userId)?.email }
}
const todays = (await api(`/matches?date=${HOY}`)).body.filter((m) => m.status === "programado")
const playoffs = todays.filter((m) => m.phase !== "regular")
const regular = todays.filter((m) => m.phase === "regular")
const pool = [...regular]
const liveM = playoffs[0] ?? pool.pop()
const [quickM, forfeitM, otherM, eventsM] = pool
const liveRef = await refOf(liveM)

const ev = evidencia("arbitro", { titulo: "Árbitro", cuenta: `${liveRef.email} (${liveRef.name}) y los árbitros asignados a los demás partidos de hoy`, dispositivo: "Celular (390 px); la pantalla pública en escritorio" })
const b = await browser()
const p = await pagina(b, CELULAR)
const fan = await pagina(b, ESCRITORIO)
const tap = async (selector) => {
  await selector.click()
  await p.locator("button.h-16").first().click()
  await p.waitForTimeout(1000)
}
const short = async (m) => {
  const d = (await api(`/matches/${m.id}`)).body
  const teams = (await api(`/seasons/${d.seasonId}`)).body.teams
  return [teams.find((t) => t.id === d.homeId).short, teams.find((t) => t.id === d.awayId).short]
}

await ev.flujo("Inicio de sesión y partidos del día", p, async (paso) => {
  await paso(`Entra ${liveRef.name} desde el celular`, () => login(p, liveRef.email))
  await paso("'Mis partidos': hoy y próximos", async () => {
    const t = await ir(p, "/inicio")
    verificar(t.includes(liveM.home.name) || t.includes(liveM.away.name), "no muestra su partido de hoy")
  })
  await paso("Calendario con sus partidos", () => ir(p, "/calendario").then(() => ""))
})

const [hs, as] = await short(liveM)
await ev.flujo(`Partido en vivo: ${liveM.home.name} vs ${liveM.away.name} (${liveM.phase === "regular" ? "temporada regular" : "liguilla"})`, p, async (paso, usar) => {
  await paso("Abre la cédula: pase de lista (suspendidos y sin validar salen bloqueados)", async () => {
    await ir(p, `/partidos/${liveM.id}/arbitro`)
    const blocked = await p.locator("ul button[aria-pressed][disabled]").count()
    return `${blocked} jugadores bloqueados`
  })
  await paso("Marca presentes a los dos equipos", async () => {
    const btns = p.locator("ul button[aria-pressed]:not([disabled])")
    const n = await btns.count()
    for (let i = 0; i < n; i++) await btns.nth(i).click()
    return `${n} presentes`
  })
  await paso("Un aficionado abre el partido en la pantalla pública", async () => {
    usar(fan)
    await fan.goto(`${WEB}/partidos/${liveM.id}`, { waitUntil: "networkidle" })
  })
  usar(p)
  await paso("Inicia el partido", async () => {
    await p.getByRole("button", { name: /Iniciar partido/ }).click()
    await p.waitForTimeout(1500)
    verificar((await api(`/matches/${liveM.id}`)).body.status === "en_vivo", "no quedó en vivo")
  })
  let ms = 0
  await paso(`Gol de ${liveM.home.name} en 2 toques (equipo y jugador)`, async () => {
    const t0 = Date.now()
    await tap(p.getByRole("button", { name: new RegExp(`Gol ${hs}`) }))
    await fan.waitForFunction(() => /\b1\s*-?\s*0\b|1\n-\n0/.test(document.body.innerText), null, { timeout: 8000 })
    ms = Date.now() - t0
  })
  await paso(`La pantalla pública muestra el 1-0 sin recargar`, async () => {
    usar(fan)
    return `${ms} ms después del toque`
  })
  usar(p)
  await paso("Tarjeta amarilla", async () => {
    await tap(p.getByRole("button", { name: "Amarilla" }).nth(1))
  })
  await paso("Deshacer el último evento: anula la amarilla y deja el gol", async () => {
    await p.getByRole("button", { name: /Deshacer último/ }).click()
    await p.waitForTimeout(2000)
    const types = (await api(`/matches/${liveM.id}`)).body.events.map((e) => e.type).join(", ")
    verificar(types === "gol", `quedaron: ${types}`)
  })
  await paso("Medio tiempo", async () => {
    await p.getByRole("button", { name: /Medio tiempo/ }).click()
    await p.waitForTimeout(800)
  })
  await paso("Inicia el 2.º tiempo", async () => {
    await p.getByRole("button", { name: /Iniciar 2.º tiempo/ }).click()
    await p.waitForTimeout(800)
  })
  await paso(`Gol de ${liveM.away.name}: empate 1-1`, async () => {
    await tap(p.getByRole("button", { name: new RegExp(`Gol ${as}`) }))
  })
  await paso("Terminar partido: pide confirmación", async () => {
    await p.getByRole("button", { name: /Terminar partido/ }).first().click()
    await p.getByRole("alertdialog").waitFor()
  })
  await paso("Confirma: el partido termina", async () => {
    await p.getByRole("alertdialog").getByRole("button", { name: /Terminar partido/ }).click()
    await p.waitForTimeout(1500)
  })
  if (liveM.phase !== "regular") {
    await paso("Liguilla empatada: intenta firmar sin penales y la app lo impide", async () => {
      await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
      const t = (await p.locator("[data-sonner-toast]", { hasText: /penales/i }).last().innerText({ timeout: 6000 }).catch(() => "")).replace(/\s+/g, " ")
      const m = (await api(`/matches/${liveM.id}`)).body
      verificar(m.status !== "validado", "firmó sin penales")
      return `${t || "no firmó"} (estado: ${m.status})`
    }, { esperados: [400, 409, 422] })
    await paso("Captura la tanda de penales 4-3", async () => {
      await p.getByLabel(/^Penales /).first().fill("4")
      await p.getByLabel(/^Penales /).last().fill("3")
      await p.getByRole("button", { name: /Guardar penales/ }).click()
      await p.waitForTimeout(1200)
      const m = (await api(`/matches/${liveM.id}`)).body
      verificar(m.homePens === 4 && m.awayPens === 3, `penales guardados: ${m.homePens}-${m.awayPens}`)
      return "penales 4-3 guardados"
    })
  }
  await paso("Observaciones y firma de la cédula", async () => {
    await p.locator("#notes").fill("Partido intenso, sin incidentes. Un jugador atendido por golpe.")
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(2000)
    const m = (await api(`/matches/${liveM.id}`)).body
    verificar(m.status === "validado", `quedó ${m.status}`)
    return `${m.homeGoals}-${m.awayGoals}${m.homePens !== null ? ` (penales ${m.homePens}-${m.awayPens})` : ""}, validado`
  })
  await paso("La pantalla pública muestra el resultado final sin recargar", async () => {
    usar(fan)
    await fan.waitForFunction(() => /Validado|Final/i.test(document.body.innerText), null, { timeout: 8000 })
  })
  usar(p)
  if (liveM.phase !== "regular") {
    await paso("La serie de liguilla queda con ganador", async () => {
      const bracket = (await api(`/seasons/${liveM.seasonId}/playoffs`)).body
      const s = bracket.phases.flatMap((x) => x.series).find((x) => x.games.some((g) => g.id === liveM.id))
      verificar(s?.winner, "sin ganador")
      const l = (await api("/leagues")).body.find((x) => x.name === liveM.league)
      await ir(p, `/ligas/${l.id}?tab=liguilla`)
      return `avanza ${s.winner.name}`
    })
  }
})

const quickRef = await refOf(quickM)
await ev.flujo(`Captura rápida al final: ${quickM.home.name} vs ${quickM.away.name}`, p, async (paso) => {
  await paso(`Entra ${quickRef.name}`, async () => {
    await p.context().clearCookies()
    await login(p, quickRef.email)
  })
  await paso("Abre la cédula y elige 'Captura rápida'", async () => {
    await ir(p, `/partidos/${quickM.id}/arbitro`)
    await p.getByRole("tab", { name: /Captura rápida/ }).click()
  })
  await paso("Pase de lista (también en captura rápida)", async () => {
    const roll = p.locator("ul button[aria-pressed]:not([disabled])")
    const n = await roll.count()
    for (let i = 0; i < n; i++) await roll.nth(i).click()
    return `${n} presentes`
  })
  await paso("Marcador 3-2 con goleadores", async () => {
    const add = (side) => p.getByRole("button", { name: new RegExp(`Sumar gol a ${side}`) })
    const grids = p.locator(".grid.grid-cols-5")
    for (let i = 0; i < 3; i++) await add(quickM.home.name).click()
    for (let i = 0; i < 2; i++) await add(quickM.away.name).click()
    for (const n of [0, 0, 1]) await grids.nth(0).locator("button").nth(n).click()
    for (const n of [2, 3]) await grids.nth(1).locator("button").nth(n).click()
  })
  await paso("Una tarjeta amarilla", async () => {
    await p.getByRole("button", { name: "Amarilla" }).click()
    await p.locator(".grid.grid-cols-5").nth(1).locator("button").nth(4).click()
  })
  await paso("Guarda el resultado", async () => {
    await p.getByRole("button", { name: /Guardar resultado/ }).click()
    await p.waitForTimeout(1500)
  })
  await paso("Firma la cédula: 3-2 validado con asistencia registrada", async () => {
    await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
    await p.waitForTimeout(1500)
    const m = (await api(`/matches/${quickM.id}`)).body
    verificar(m.status === "validado" && m.homeGoals === 3 && m.awayGoals === 2, `quedó ${m.status} ${m.homeGoals}-${m.awayGoals}`)
    const attended = m.lineups.filter((l) => l.checkedIn).length
    verificar(attended > 0, "no registró asistencia")
    return `asistencia de ${attended} jugadores`
  })
  await paso("Partido público con goles y cédula", () => ir(p, `/partidos/${quickM.id}`).then(() => ""))
})

const fRef = await refOf(forfeitM)
await ev.flujo(`No presentación: ${forfeitM.home.name} vs ${forfeitM.away.name}`, p, async (paso) => {
  await paso(`Entra ${fRef.name} y abre la cédula`, async () => {
    await p.context().clearCookies()
    await login(p, fRef.email)
    await ir(p, `/partidos/${forfeitM.id}/arbitro`)
  })
  await paso("'No llegó' en un equipo: pide confirmación", async () => {
    await p.getByRole("button", { name: /No llegó/ }).first().click()
    await p.getByRole("alertdialog").waitFor()
  })
  await paso("Registra: marcador de reglamento", async () => {
    await p.getByRole("alertdialog").getByRole("button", { name: "Registrar" }).click()
    await p.waitForTimeout(1500)
    const m = (await api(`/matches/${forfeitM.id}`)).body
    verificar(m.status === "forfeit", `quedó ${m.status}`)
    return `${m.homeGoals}-${m.awayGoals}`
  })
})

if (eventsM) {
  const eRef = await refOf(eventsM)
  const season = (await api(`/seasons/${eventsM.seasonId}`)).body
  const [ehs, eas] = await short(eventsM)
  let redPlayer = ""
  await ev.flujo(`Todos los eventos y tarjetas: ${eventsM.home.name} vs ${eventsM.away.name}`, p, async (paso, usar) => {
    await paso("Preparación: el admin activa la tarjeta azul en las reglas de la liga", async () => {
      const config = { ...season.config, discipline: { ...season.config.discipline, blueCard: { enabled: true, minutes: 5 } } }
      const r = await api(`/seasons/${eventsM.seasonId}`, { method: "PATCH", cookie: adminC, body: { config } })
      verificar(r.status < 300, `no se pudo: ${JSON.stringify(r.body).slice(0, 120)}`)
      await p.context().clearCookies()
      await login(p, eRef.email)
      await ir(p, `/ligas/${season.leagueId}?tab=reglas`)
      return "Tarjeta azul activa (5 min fuera)"
    })
    await paso(`${eRef.name} abre la cédula, pasa lista e inicia`, async () => {
      await ir(p, `/partidos/${eventsM.id}/arbitro`)
      const btns = p.locator("ul button[aria-pressed]:not([disabled])")
      for (let i = 0, n = await btns.count(); i < n; i++) await btns.nth(i).click()
      await p.getByRole("button", { name: /Iniciar partido/ }).click()
      await p.waitForTimeout(1500)
    })
    await paso("Botones de evento por equipo: gol, amarilla, roja, cambio, penal, autogol y azul", async () => {
      verificar((await p.getByRole("button", { name: "Azul" }).count()) === 2, "no aparece la tarjeta azul")
    })
    await paso(`Gol de penal de ${eventsM.home.name}`, async () => {
      await tap(p.getByRole("button", { name: "Penal" }).first())
      return await aviso(p)
    })
    await paso(`Autogol de ${eventsM.away.name} (cuenta para ${eventsM.home.name})`, async () => {
      await tap(p.getByRole("button", { name: "Autogol" }).nth(1))
      return await aviso(p)
    })
    await paso(`Cambio en ${eventsM.home.name}`, async () => {
      await tap(p.getByRole("button", { name: "Cambio" }).first())
      return await aviso(p)
    })
    await paso(`Tarjeta azul en ${eventsM.home.name} (sale 5 minutos)`, async () => {
      await tap(p.getByRole("button", { name: "Azul" }).first())
      return await aviso(p)
    })
    await paso(`Tarjeta roja en ${eventsM.away.name}`, async () => {
      await p.getByRole("button", { name: "Roja" }).nth(1).click()
      redPlayer = (await p.locator("button.h-16").first().innerText()).replace(/\s+/g, " ")
      await p.locator("button.h-16").first().click()
      await p.waitForTimeout(1000)
      return `${redPlayer}: ${await aviso(p)}`
    })
    await paso("Medio tiempo, 2.º tiempo y terminar", async () => {
      await p.getByRole("button", { name: /Medio tiempo/ }).click()
      await p.waitForTimeout(800)
      await p.getByRole("button", { name: /Iniciar 2.º tiempo/ }).click()
      await p.waitForTimeout(800)
      await p.getByRole("button", { name: /Terminar partido/ }).first().click()
      await p.getByRole("alertdialog").getByRole("button", { name: /Terminar partido/ }).click()
      await p.waitForTimeout(1500)
    })
    await paso("Firma la cédula: quedan los 5 eventos y el marcador cuenta el penal y el autogol", async () => {
      await p.getByRole("button", { name: /Firmar y cerrar cédula/ }).click()
      await p.waitForTimeout(2000)
      const m = (await api(`/matches/${eventsM.id}`)).body
      const types = m.events.map((e) => e.type).sort().join(", ")
      verificar(m.status === "validado", `quedó ${m.status}`)
      verificar(["autogol", "azul", "cambio", "penal", "roja"].every((t) => types.includes(t)), `eventos: ${types}`)
      verificar(m.homeGoals === 2 && m.awayGoals === 0, `marcador ${m.homeGoals}-${m.awayGoals}`)
      return `${m.homeGoals}-${m.awayGoals}; eventos: ${types}`
    })
    await paso("Cédula pública: eventos y tarjetas", async () => {
      await ir(p, `/partidos/${eventsM.id}?tab=eventos`)
    })
    await paso("La cédula no debe decir que el capitán firmó (no existe la firma del capitán)", async () => {
      const t = await ir(p, `/partidos/${eventsM.id}?tab=cedula`)
      verificar(!/Capitán firmó/.test(t), "HALLAZGO: al firmar el árbitro, la cédula dice 'Capitán firmó' en los dos equipos, pero la app no tiene firma del capitán: el texto sale de signedAt del árbitro")
    }, { continuar: true })
    await paso(`La roja suspende a ${redPlayer.split(" ").slice(1).join(" ") || "el jugador"}: su ficha lo marca suspendido`, async () => {
      const m = (await api(`/matches/${eventsM.id}`)).body
      const red = m.events.find((e) => e.type === "roja")
      const t = await ir(p, `/jugadores/${red.playerId}`)
      verificar(/Suspendido/i.test(t), "la ficha no lo marca suspendido")
      return red.player
    })
    const a = await pagina(b, ESCRITORIO)
    await login(a, "adrian.olvera@lastkt.mx")
    usar(a)
    await paso("El admin lo ve en Disciplina con su suspensión", async () => {
      await ir(a, "/admin/disciplina")
      const chip = a.getByRole("radiogroup", { name: "Temporada" }).getByRole("radio", { name: new RegExp(eventsM.league) })
      if (await chip.count()) await chip.first().click()
      await a.waitForLoadState("networkidle")
      const red = (await api(`/matches/${eventsM.id}`)).body.events.find((e) => e.type === "roja")
      verificar((await texto(a, "main")).includes(red.player), "no aparece en Disciplina")
    })
    usar(p)
    await a.context().close()
  })
}

const nextRef = await refOf(otherM)
const outsider = users.find((u) => u.id !== nextRef.userId && u.email.endsWith("@lastkt.mx"))
await ev.flujo("Un árbitro no asignado no puede capturar", p, async (paso) => {
  await paso(`Entra ${outsider.name} (no tiene asignado ${otherM.home.name} vs ${otherM.away.name})`, async () => {
    await p.context().clearCookies()
    await login(p, outsider.email)
  })
  await paso("Abre la cédula del partido ajeno: la pantalla lo rechaza", async () => {
    const t = await ir(p, `/partidos/${otherM.id}/arbitro`)
    verificar(/Solo el árbitro asignado/i.test(t), "dejó entrar")
  }, { esperados: [403] })
  await paso("La API también lo rechaza (403)", async () => {
    const st = await p.evaluate((id) => fetch(`/api/matches/${id}/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ period: "1T" }) }).then((x) => x.status), otherM.id)
    verificar(st === 403, `respondió ${st}`)
    return "POST /matches/:id/start → 403"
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
