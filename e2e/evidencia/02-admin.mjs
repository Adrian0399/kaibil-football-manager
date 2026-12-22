// Administrador: todo lo que hace desde la interfaz, en escritorio (y un repaso en celular).
import { api, apiLogin, aviso, browser, CELULAR, desborde, ESCRITORIO, evidencia, HOY, ir, login, pagina, texto, verificar } from "./lib.mjs"

const EMAIL = "adrian.olvera@lastkt.mx"
const ev = evidencia("admin", { titulo: "Administrador", cuenta: `${EMAIL} (Adrián Olvera)`, dispositivo: "Escritorio (1280 px); repaso en celular (390 px)" })
const b = await browser()
const p = await pagina(b, ESCRITORIO)
const cookie = await apiLogin(EMAIL)
const leagues = (await api("/leagues")).body
const byName = (n) => leagues.find((l) => l.name === n)
const seasonOf = async (l) => {
  const d = (await api(`/leagues/${l.id}`)).body
  return d.currentSeason ?? d.seasons?.[0]
}
const next = () => p.getByRole("button", { name: /Siguiente/ }).click()

await ev.flujo("Inicio de sesión y panel", p, async (paso) => {
  await paso("Entra con correo y contraseña", () => login(p, EMAIL))
  await paso("Inicio del administrador: pendientes, partidos de hoy y actividad", () => ir(p, "/inicio").then(() => ""))
  await paso("Panel 'Administrar'", () => ir(p, "/admin").then(() => ""))
})

// ---------------------------------------------------------------- ligas y temporadas
await ev.flujo("Nueva liga con el asistente de 5 pasos", p, async (paso) => {
  await paso("Abre el asistente", () => ir(p, "/admin/nueva-liga").then(() => ""))
  await paso("Paso 1: nombre, temporada, categoría Veteranos y 7v7", async () => {
    await p.locator("#nl-name").fill("Liga domingo Veteranos")
    await p.locator("#nl-season").fill("Invierno 2027")
    await p.getByRole("button", { name: "Veteranos", exact: true }).click()
    await p.getByRole("button", { name: "7v7", exact: true }).click()
  })
  await paso("Paso 2: 8 equipos con nombre", async () => {
    await next()
    const count = async () => Number(await p.locator(".font-display.w-12").innerText())
    while ((await count()) < 8) await p.getByRole("button", { name: "Agregar equipo" }).click()
    while ((await count()) > 8) await p.getByRole("button", { name: "Quitar equipo" }).click()
    const names = ["Veteranos del Norte", "Leyendas Cumbres", "Club Abuelos FC", "Real Contry Master", "Atlético 40", "Deportivo Mitras Veteranos", "Unión Anáhuac", "Los de Siempre"]
    for (let i = 0; i < 8; i++) await p.getByLabel(`Equipo ${i + 1}`, { exact: true }).fill(names[i])
  })
  await paso("Paso 3: reglas (puntos, liguilla, descenso)", async () => {
    await next()
    await p.waitForTimeout(300)
  })
  await paso("Paso 4: sede, domingo 3:00 pm, 2 horarios en 2 canchas y primera jornada", async () => {
    await next()
    await p.getByRole("button", { name: "Complejo Las TKT" }).click()
    await p.getByRole("button", { name: "D", exact: true }).click()
    await p.locator("#d-t-0").fill("15:00")
    await p.locator("#d-m-0").fill("50")
    await p.locator("#d-s-0").fill("2")
    await p.getByRole("button", { name: "Cancha 1", exact: true }).click()
    await p.getByRole("button", { name: "Cancha 2", exact: true }).click()
    await p.locator("#nl-start").fill("2027-01-10")
  })
  await paso("Paso 5: vista previa del calendario", async () => {
    await next()
    await p.waitForTimeout(1500)
    verificar(/Jornada 1|J1 /i.test(await texto(p, "main")), "la vista previa no muestra jornadas")
  })
  await paso("Crea y publica: abre la liga nueva", async () => {
    await p.getByRole("button", { name: /Crear y publicar/ }).click()
    await p.waitForURL(/\/ligas\//, { timeout: 20000 })
    await p.waitForLoadState("networkidle")
  })
  await paso("Jornadas publicadas: 7 jornadas de 4 partidos", async () => {
    const l = (await api("/leagues")).body.find((x) => x.name === "Liga domingo Veteranos")
    await ir(p, `/ligas/${l.id}?tab=jornadas`)
    const s = await seasonOf(l)
    const rounds = (await api(`/seasons/${s.id}/rounds`)).body
    const n = rounds.flatMap((r) => r.matches).length
    verificar(rounds.length === 7 && n === 28, `${rounds.length} jornadas, ${n} partidos`)
    return `${rounds.length} jornadas, ${n} partidos`
  })
})

const done = byName("Liga lunes 2da fuerza")
await ev.flujo(`Nueva temporada de una liga terminada (${done.name})`, p, async (paso) => {
  await paso("Pestaña Temporada: temporada cerrada", () => ir(p, `/ligas/${done.id}?tab=temporada`).then(() => ""))
  await paso("'Abrir nueva temporada con estas reglas'", async () => {
    await p.getByRole("button", { name: /Abrir nueva temporada/ }).click()
    await p.waitForURL(/nueva-liga/)
    await p.waitForLoadState("networkidle")
  })
  await paso("Nombre, primera jornada y 'Inscribir a los mismos equipos'", async () => {
    await p.locator("#ns-name").fill("Invierno 2027")
    await p.locator("#ns-start").fill("2027-01-11")
  })
  await paso("Crea la temporada: queda en inscripciones con los mismos equipos", async () => {
    await p.getByRole("button", { name: "Crear temporada" }).click()
    await p.waitForURL(/tab=temporada/, { timeout: 15000 })
    await p.waitForLoadState("networkidle")
    const s = await seasonOf(done)
    return `${s.name}: ${s.status}`
  })
  await paso("La pantalla muestra la temporada nueva sin recargar", async () => {
    const t = await texto(p, "main")
    verificar(/Invierno 2027/.test(t), "HALLAZGO: tras crear la temporada, la liga sigue mostrando 'Verano 2026 · Cerrada'; la API ya tiene 'Invierno 2027' en inscripciones. Hay que recargar la página")
  }, { continuar: true })
  await paso("Al recargar aparece 'Invierno 2027 · Inscripciones'", async () => {
    await p.reload({ waitUntil: "networkidle" })
    verificar(/Invierno 2027/.test(await texto(p, "main")), "tampoco al recargar")
  })
  await paso("Inscribe un equipo nuevo", async () => {
    await p.getByLabel("Nombre del equipo").fill("Halcones Escobedo")
    await p.getByRole("button", { name: /Inscribir/ }).click()
    return await aviso(p)
  })
  await paso("Da de baja al equipo recién inscrito", async () => {
    await p.getByRole("button", { name: "Dar de baja a Halcones Escobedo" }).click()
    return await aviso(p)
  })
  await paso("Genera el calendario en borrador", async () => {
    await p.getByRole("button", { name: /Generar calendario/ }).click()
    return await aviso(p)
  })
  await paso("Revisa el borrador en Jornadas", async () => {
    await ir(p, `/ligas/${done.id}?tab=jornadas`)
  })
  await paso("Publica el calendario (avisa a DT y árbitros)", async () => {
    await ir(p, `/ligas/${done.id}?tab=temporada`)
    await p.getByRole("button", { name: /Publicar/ }).click()
    const t = await aviso(p)
    const s = await seasonOf(done)
    verificar(s.status === "en_curso", `quedó ${s.status}`)
    return t
  })
})

const fem = byName("Liga sábado femenil")
await ev.flujo(`Liguilla en curso (${fem.name})`, p, async (paso) => {
  await paso("Cuadro de liguilla", () => ir(p, `/ligas/${fem.id}?tab=liguilla`).then(() => ""))
  await paso("'Avanzar liguilla' con semifinales sin jugar: explica qué falta", async () => {
    await ir(p, `/ligas/${fem.id}?tab=temporada`)
    await p.getByRole("button", { name: /Avanzar liguilla/ }).click()
    return await aviso(p)
  }, { esperados: [400, 409, 422] })
})

const mid = byName("Liga domingo 2da fuerza")
await ev.flujo(`Ajuste de puntos (${mid.name})`, p, async (paso) => {
  await paso("Pestaña Reglas: reglas y ajustes", () => ir(p, `/ligas/${mid.id}?tab=reglas`).then(() => ""))
  let team = ""
  await paso("Resta 3 puntos a un equipo con motivo", async () => {
    await p.getByRole("combobox", { name: "Equipo" }).click()
    const opt = p.getByRole("option").nth(2)
    team = (await opt.innerText()).trim()
    await opt.click()
    await p.getByLabel("Puntos").fill("-3")
    await p.getByLabel("Motivo").fill("Alineación indebida en la jornada 5")
    await p.getByRole("button", { name: "Aplicar ajuste" }).click()
    return `${team}: ${await aviso(p)}`
  })
  await paso("La tabla refleja el ajuste", () => ir(p, `/ligas/${mid.id}?tab=tabla`).then(() => ""))
  await paso("Quita el ajuste", async () => {
    await ir(p, `/ligas/${mid.id}?tab=reglas`)
    await p.getByRole("button", { name: "Quitar ajuste" }).first().click()
    await p.waitForTimeout(1200)
  })
})

// ---------------------------------------------------------------- usuarios
await ev.flujo("Usuarios: cuentas, filtros e invitaciones", p, async (paso) => {
  await paso("Lista de cuentas", () => ir(p, "/admin/usuarios").then(() => ""))
  await paso("Filtra por rol: Árbitro", async () => {
    await p.getByRole("radiogroup", { name: "Rol" }).getByRole("radio", { name: "Árbitro" }).click()
    await p.waitForLoadState("networkidle")
  })
  await paso("Busca por nombre", async () => {
    await p.getByRole("radiogroup", { name: "Rol" }).getByRole("radio", { name: "Todos" }).click()
    await p.getByLabel("Buscar usuarios").fill("Jorge Medina")
    await p.waitForTimeout(1200)
    verificar(/Jorge Medina/.test(await texto(p, "main")), "no encontró a Jorge Medina")
  })
  await paso("Pestaña 'Por validar'", () => ir(p, "/admin/usuarios?tab=validar").then(() => ""))
  await paso("Abre 'Invitar usuario' y elige Árbitro", async () => {
    await ir(p, "/admin/usuarios")
    await p.getByRole("button", { name: /Invitar usuario/ }).first().click()
    await p.getByRole("button", { name: "Árbitro", exact: true }).click()
    await p.locator("#iu-name").fill("Ramiro Quintanilla Peña")
    await p.locator("#iu-contact").fill("8129998877")
  })
  let code = ""
  await paso("Envía la invitación: muestra código y enlace para compartir", async () => {
    await p.getByRole("button", { name: /Enviar invitación/ }).click()
    await p.waitForTimeout(1200)
    const t = await texto(p, "[role=dialog]")
    code = t.match(/[A-Z0-9]{3,6}-[A-Z0-9]{3,6}/)?.[0] ?? ""
    verificar(/código|enlace/i.test(t), "no muestra el código o el enlace")
    return code ? `código ${code}` : "código mostrado"
  })
  await paso("Pestaña 'Invitaciones': aparece pendiente", async () => {
    await p.keyboard.press("Escape")
    await ir(p, "/admin/usuarios?tab=invitaciones")
    verificar(/Ramiro Quintanilla/.test(await texto(p, "main")), "no aparece la invitación")
  })
  await paso("Cancela la invitación", async () => {
    await p.locator("tr", { hasText: "Ramiro Quintanilla" }).getByRole("button", { name: /Cancelar invitación/ }).click()
    return await aviso(p)
  })
  await paso("Invita a un DT para un equipo", async () => {
    await ir(p, "/admin/usuarios")
    await p.getByRole("button", { name: /Invitar usuario/ }).first().click()
    await p.getByRole("button", { name: "Director técnico", exact: true }).click()
    await p.locator("#iu-name").fill("Gerardo Leal Sepúlveda")
    await p.locator("#iu-contact").fill("8127770011")
    await p.locator("[role=dialog] [role=combobox]").first().click()
    await p.getByRole("option").first().click()
    await p.getByRole("button", { name: /Enviar invitación/ }).click()
    await p.waitForTimeout(1200)
    verificar(/código|enlace/i.test(await texto(p, "[role=dialog]")), "no se envió")
  })
  await p.keyboard.press("Escape").catch(() => {})
})

// ---------------------------------------------------------------- equipos
await ev.flujo("Equipos: buscar y editar", p, async (paso) => {
  await paso("Lista de equipos", () => ir(p, "/admin/equipos").then(() => ""))
  await paso("Busca 'Dragones Mitras'", async () => {
    await p.getByLabel("Buscar equipo").fill("Dragones Mitras")
    await p.waitForTimeout(800)
  })
  await paso("Abre 'Editar': nombre, abreviatura, colores y DT", async () => {
    await p.getByRole("button", { name: /Editar/ }).first().click()
    await p.locator("#et-name").fill("Dragones Mitras FC")
  })
  await paso("Guarda los cambios", async () => {
    await p.getByRole("button", { name: /Guardar/ }).first().click()
    return await aviso(p)
  })
})

// ---------------------------------------------------------------- disciplina
{
  const dom1 = byName("Liga domingo 1ra fuerza")
  const s = await seasonOf(dom1)
  const st = (await api(`/seasons/${s.id}`)).body.teams[2]
  const victim = (await api(`/season-teams/${st.id}/roster`)).body.find((r) => r.status === "activo")
  await ev.flujo("Disciplina: sanción manual y levantarla", p, async (paso) => {
    await paso("Pantalla de disciplina: suspendidos y tarjetas", () => ir(p, "/admin/disciplina").then(() => ""))
    await paso(`Nueva sanción: busca a ${victim.name}`, async () => {
      await p.getByRole("button", { name: /Nueva sanción/ }).first().click()
      await p.locator("#sn-q").fill(victim.name)
      await p.waitForTimeout(1200)
      await p.locator("[role=dialog] li button").first().click()
      await p.locator("#sn-games").fill("2")
      await p.locator("#sn-reason").fill("Agresión verbal al árbitro al final del partido")
    })
    await paso("Aplica la sanción de 2 partidos", async () => {
      await p.getByRole("button", { name: /Aplicar sanción/ }).click()
      return await aviso(p)
    })
    await paso("Levanta la sanción", async () => {
      await p.waitForTimeout(800)
      await p.locator("li", { hasText: victim.name }).first().getByRole("button", { name: /Levantar/ }).click()
      await p.waitForTimeout(500)
      const dlg = p.locator("[role=dialog], [role=alertdialog]")
      if (await dlg.count()) {
        const input = dlg.locator("textarea, input").first()
        if (await input.count()) await input.fill("Apelación aceptada por la comisión")
        await dlg.getByRole("button", { name: /Levantar|Confirmar/ }).last().click()
      }
      return await aviso(p)
    })
    await paso("La bitácora registra la sanción con el nombre del jugador", async () => {
      await ir(p, "/admin/bitacora")
      await p.getByLabel("Buscar en la bitácora").fill(victim.name.split(" ")[0])
      await p.waitForTimeout(1500)
      verificar(/sanci/i.test(await texto(p, "main")), "no aparece la sanción")
    })
  })
}

// ---------------------------------------------------------------- pagos
await ev.flujo("Pagos: estado de cuenta, cobro y cargos", p, async (paso) => {
  await paso("Resumen de pagos de la temporada", () => ir(p, "/admin/pagos").then(() => ""))
  await paso("Filtra 'Vencidos'", async () => {
    await p.getByRole("radiogroup", { name: "Estado" }).getByRole("radio", { name: "Vencidos" }).click()
  })
  await paso("Abre el estado de cuenta de un equipo con adeudo", async () => {
    await p.getByRole("radiogroup", { name: "Estado" }).getByRole("radio", { name: "Con saldo" }).click()
    await p.locator("main ul button[aria-pressed]").first().click()
    await p.waitForTimeout(800)
  })
  await paso("Cobra un adeudo en efectivo", async () => {
    await p.getByRole("button", { name: "Cobrar", exact: true }).first().click()
    await p.getByRole("button", { name: "Efectivo", exact: true }).click()
    await p.getByRole("button", { name: "Confirmar pago" }).click()
    return await aviso(p)
  })
  await paso("Agrega un cargo nuevo (multa de $150)", async () => {
    await p.getByRole("button", { name: /Nuevo cargo/ }).click()
    await p.getByLabel("Concepto").fill("Multa por llegar sin uniforme completo")
    await p.getByLabel("Monto en pesos").fill("150")
    await p.getByRole("button", { name: "Agregar", exact: true }).click()
    return await aviso(p)
  })
  await paso("Consulta los pagos de una temporada cerrada", async () => {
    const closed = p.getByRole("radiogroup", { name: "Temporada" }).getByRole("radio", { name: /\(cerrada\)/ }).first()
    verificar(await closed.count(), "no aparecen temporadas cerradas")
    await closed.click()
    await p.waitForLoadState("networkidle")
    return await closed.innerText()
  })
})

await ev.flujo("Bitácora", p, async (paso) => {
  await paso("Actividad reciente", () => ir(p, "/admin/bitacora").then(() => ""))
  await paso("Filtra por tipo", async () => {
    const chips = p.getByRole("radiogroup", { name: "Tipo" }).getByRole("radio")
    await chips.nth(1).click()
    await p.waitForLoadState("networkidle")
    return await chips.nth(1).innerText()
  })
})

await ev.flujo("Configuración de la instancia", p, async (paso) => {
  await paso("Datos de la liga, contacto, módulos y cuotas", () => ir(p, "/admin/configuracion").then(() => ""))
  await paso("Cambia el teléfono de contacto y guarda", async () => {
    await p.getByLabel(/tel[eé]fono/i).first().fill("8180001499")
    await p.getByRole("button", { name: /Guardar cambios/ }).click()
    const t = await aviso(p)
    verificar((await api("/instance")).body.contactPhone === "8180001499", "no se guardó")
    return t
  })
  await paso("Lo regresa como estaba", async () => {
    await p.getByLabel(/tel[eé]fono/i).first().fill("8180001450")
    await p.getByRole("button", { name: /Guardar cambios/ }).click()
    return await aviso(p)
  })
})

// ---------------------------------------------------------------- sedes
await ev.flujo("Sedes y canchas", p, async (paso) => {
  await paso("Sedes con canchas, fotos y bloqueos", () => ir(p, "/sedes").then(() => ""))
  await paso("Nueva sede: datos y servicios", async () => {
    await p.getByRole("button", { name: /Nueva sede/ }).click()
    await p.locator("#v-name").fill("Unidad Deportiva Escobedo")
    await p.locator("#v-addr").fill("Av. Raúl Salinas 500, Escobedo, N.L.")
    await p.locator("#v-lat").fill("25.7953")
    await p.locator("#v-lng").fill("-100.3166")
    await p.locator("#v-hours").fill("Lun a dom 7:00 a 23:00")
    await p.locator("#v-phone").fill("8183330000")
    await p.getByRole("button", { name: "Estacionamiento" }).click()
    await p.getByRole("button", { name: "Iluminación" }).click()
  })
  await paso("Guarda la sede", async () => {
    await p.getByRole("button", { name: "Guardar sede" }).click()
    return await aviso(p)
  })
  await paso("Agrega una cancha a la sede nueva", async () => {
    await p.waitForTimeout(800)
    const card = p.locator("section, article, li, div").filter({ hasText: "Unidad Deportiva Escobedo" }).filter({ has: p.getByRole("button", { name: /Cancha/ }) }).last()
    await card.getByRole("button", { name: /^Cancha$/ }).click()
    await p.locator("#f-name").fill("Cancha A")
    await p.getByRole("button", { name: /Guardar/ }).last().click()
    return await aviso(p)
  })
  await paso("Bloquea una cancha por mantenimiento", async () => {
    await p.getByRole("button", { name: /Bloquear cancha/ }).first().click()
    await p.locator("#bl-date").fill("2027-02-14")
    await p.locator("#bl-reason").fill("Cambio de redes y pintura")
    await p.getByRole("button", { name: "Bloquear", exact: true }).click()
    return await aviso(p)
  })
  await paso("Quita el bloqueo", async () => {
    await p.getByRole("button", { name: "Quitar bloqueo" }).first().click()
    return await aviso(p)
  })
})

// ---------------------------------------------------------------- partidos
{
  const upcoming = (await api(`/matches?from=${HOY}&to=2027-01-31&status=programado`)).body.filter((m) => m.date > HOY)
  const target = upcoming.find((m) => m.league === "Liga sábado 1ra fuerza")
  const busy = upcoming.find((m) => m.id !== target.id && m.date === target.date && m.time === target.time && m.field !== target.field)
  await ev.flujo(`Reprogramar un partido (${target.home.name} vs ${target.away.name})`, p, async (paso) => {
    await paso("Detalle del partido programado", () => ir(p, `/partidos/${target.id}`).then(() => ""))
    await paso("Abre 'Fecha, cancha y árbitro'", async () => {
      await p.getByRole("button", { name: /Reprogramar o asignar árbitro/ }).click()
      await p.waitForTimeout(500)
    })
    if (busy) {
      await paso(`Intenta moverlo a la cancha ocupada (${busy.field}): avisa del choque`, async () => {
        await p.locator("[role=dialog] [role=combobox]").first().click()
        await p.getByRole("option", { name: new RegExp(`^${busy.field}`) }).click()
        await p.locator("#r-reason").fill("Prueba de choque")
        await p.getByRole("button", { name: "Guardar", exact: true }).click()
        const t = await aviso(p)
        verificar(/ya tiene un partido|otro partido/i.test(t), "no avisó del choque")
        return t
      }, { esperados: [400, 409] })
    }
    await paso("Lo mueve al 24 de enero 4:40 pm en su cancha, con motivo", async () => {
      await p.locator("#r-date").fill("2027-01-24")
      await p.locator("#r-time").fill("16:40")
      await p.locator("[role=dialog] [role=combobox]").first().click()
      await p.getByRole("option", { name: new RegExp(`^${target.field}`) }).click()
      await p.locator("#r-reason").fill("Mantenimiento del pasto sintético")
    })
    await paso("Guarda: queda 'reprogramado'", async () => {
      await p.getByRole("button", { name: "Guardar", exact: true }).click()
      const t = await aviso(p)
      const m = (await api(`/matches/${target.id}`)).body
      verificar(m.status === "reprogramado" && m.date === "2027-01-24", `quedó ${m.status} ${m.date}`)
      await p.keyboard.press("Escape").catch(() => {})
      return t
    })
  })

  const played = (await api(`/matches?from=2026-11-01&to=${HOY}&status=validado`)).body.find((m) => m.league === "Liga domingo 2da fuerza")
  await ev.flujo(`Corregir un resultado validado (${played.home.name} vs ${played.away.name})`, p, async (paso) => {
    const before = (await api(`/matches/${played.id}`)).body
    await paso("Partido validado", () => ir(p, `/partidos/${played.id}`).then(() => ""))
    await paso("Abre 'Corregir resultado': eventos actuales", async () => {
      await p.getByRole("button", { name: /Corregir resultado/ }).first().click()
      await p.waitForTimeout(500)
    })
    await paso("Quita un gol y agrega otro al rival", async () => {
      await p.getByRole("button", { name: "Quitar evento" }).first().click()
      await p.locator("[role=dialog]").getByRole("button", { name: played.away.name }).click()
      await p.locator("[role=dialog] [role=combobox]").last().click()
      await p.getByRole("option").first().click()
      await p.getByRole("button", { name: /Agregar gol/ }).click()
      await p.locator("#c-reason").fill("El árbitro anotó mal al goleador del segundo gol")
    })
    await paso("Guarda la corrección: recalcula tabla y estadísticas", async () => {
      await p.getByRole("button", { name: "Guardar corrección" }).click()
      const t = await aviso(p)
      const after = (await api(`/matches/${played.id}`)).body
      return `${t} (${before.homeGoals}-${before.awayGoals} → ${after.homeGoals}-${after.awayGoals})`
    })
  })

  const rain = upcoming.find((x) => x.league === "Liga domingo 3ra fuerza")
  await ev.flujo(`Suspender un partido por lluvia (${rain.home.name} vs ${rain.away.name})`, p, async (paso) => {
    await paso("Partido programado", () => ir(p, `/partidos/${rain.id}`).then(() => ""))
    await paso("Abre 'Suspender o cancelar' y escribe el motivo", async () => {
      await p.getByRole("button", { name: /Suspender/ }).first().click()
      await p.locator("#s-reason").fill("Tormenta eléctrica")
    })
    await paso("Suspende: queda 'suspendido'", async () => {
      await p.locator("[role=dialog]").getByRole("button", { name: "Suspender", exact: true }).click()
      const t = await aviso(p)
      const m = (await api(`/matches/${rain.id}`)).body
      verificar(m.status === "suspendido", `quedó ${m.status}`)
      return t
    })
  })
}

await ev.flujo("Avisos y perfil", p, async (paso) => {
  await paso("Notificaciones", () => ir(p, "/notificaciones").then(() => ""))
  await paso("Perfil", () => ir(p, "/perfil").then(() => ""))
})
await p.context().close()

{
  const m = await pagina(b, CELULAR)
  await ev.flujo("Pantallas del administrador en celular", m, async (paso) => {
    await paso("Entra desde el celular", () => login(m, EMAIL))
    for (const [n, path] of [["Inicio", "/inicio"], ["Administrar", "/admin"], ["Usuarios", "/admin/usuarios"], ["Equipos", "/admin/equipos"], ["Disciplina", "/admin/disciplina"], ["Pagos", "/admin/pagos"], ["Bitácora", "/admin/bitacora"], ["Configuración", "/admin/configuracion"], ["Nueva liga", "/admin/nueva-liga"], ["Sedes", "/sedes"]]) {
      await paso(`${n} sin desbordes`, async () => {
        await ir(m, path)
        const ov = await desborde(m)
        verificar(ov <= 2, `desborde de ${ov}px`)
      })
    }
  })
  await m.context().close()
}

ev.cerrar()
await b.close()
