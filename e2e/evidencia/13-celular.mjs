// Diseño en celular (390 px): cada pantalla de cada rol, sin desborde horizontal.
import { api, browser, CELULAR, desborde, evidencia, HOY, ir, login, pagina, verificar } from "./lib.mjs"

const ev = evidencia("celular", { titulo: "Diseño en celular", cuenta: "Visitante, administrador, árbitro, DT y jugador del seed", dispositivo: "Chrome como celular de 390 px" })
const L = (await api("/leagues")).body
const mid = L.find((l) => l.name === "Liga domingo 2da fuerza")
const po = L.find((l) => l.name === "Liga domingo 1ra fuerza")
const m = (await api(`/matches?from=${HOY.slice(0, 8)}01&to=${HOY}&status=validado`)).body.at(-1)
const st = (await api(`/seasons/${m.seasonId}`)).body.teams[0]
const pl = (await api(`/season-teams/${st.id}/roster`)).body[0]

const roles = [
  ["Visitante", null, [["Portada", "/"], ["Ligas", "/ligas"], ...["tabla", "jornadas", "liguilla", "estadisticas", "equipos", "reglas"].map((t) => [`Liga: ${t}`, `/ligas/${mid.id}?tab=${t}`]), ["Cuadro de liguilla", `/ligas/${po.id}?tab=liguilla`], ["Partido: eventos", `/partidos/${m.id}`], ["Partido: alineaciones", `/partidos/${m.id}?tab=alineaciones`], ["Partido: cédula", `/partidos/${m.id}?tab=cedula`], ["Equipo", `/equipos/${st.teamId}`], ["Equipo: partidos", `/equipos/${st.teamId}?tab=partidos`], ["Jugador", `/jugadores/${pl.playerId}`], ["Calendario", "/calendario"], ["En vivo", "/en-vivo"], ["Sedes", "/sedes"], ["Privacidad", "/privacidad"], ["Entrar", "/login"], ["Registro", "/registro"], ["Recuperar", "/recuperar"]]],
  ["Administrador", "adrian.olvera@lastkt.mx", [["Inicio", "/inicio"], ["Administrar", "/admin"], ["Usuarios", "/admin/usuarios"], ["Por validar", "/admin/usuarios?tab=validar"], ["Invitaciones", "/admin/usuarios?tab=invitaciones"], ["Equipos", "/admin/equipos"], ["Disciplina", "/admin/disciplina"], ["Pagos", "/admin/pagos"], ["Bitácora", "/admin/bitacora"], ["Configuración", "/admin/configuracion"], ["Nueva liga", "/admin/nueva-liga"], ["Sedes", "/sedes"], ["Temporada", `/ligas/${mid.id}?tab=temporada`], ["Partido (acciones)", `/partidos/${m.id}`], ["Notificaciones", "/notificaciones"], ["Perfil", "/perfil"]]],
  ["Árbitro", "carlos.ruiz@lastkt.mx", [["Mis partidos", "/inicio"], ["Calendario", "/calendario"], ["Perfil", "/perfil"]]],
  ["DT", "jorge.medina@lastkt.mx", [["Inicio", "/inicio"], ["Calendario", "/calendario"], ["Notificaciones", "/notificaciones"]]],
  ["Jugador", "luis.angel@lastkt.mx", [["Inicio", "/inicio"], ["Credencial", `/jugadores/${pl.playerId}?tab=credencial`], ["Perfil", "/perfil"], ["Notificaciones", "/notificaciones"]]],
]
const b = await browser()
for (const [rol, email, paths] of roles) {
  const p = await pagina(b, CELULAR)
  if (email) await login(p, email)
  if (rol === "DT") {
    const me = await p.evaluate(() => fetch("/api/auth/me").then((r) => r.json()))
    for (const t of me.teamIds.slice(0, 1)) paths.push(["Plantel", `/equipos/${t}?tab=plantel`], ["Alineación", `/equipos/${t}?tab=alineacion`], ["Pagos del equipo", `/equipos/${t}?tab=pagos`])
  }
  await ev.flujo(`${rol}: pantallas a 390 px`, p, async (paso) => {
    for (const [nombre, path] of paths) {
      await paso(`${nombre} sin desborde`, async () => {
        await ir(p, path)
        const ov = await desborde(p)
        verificar(ov <= 1, `la página es ${ov}px más ancha que la pantalla`)
      }, { continuar: true })
    }
  })
  await p.context().close()
}
ev.cerrar()
await b.close()
