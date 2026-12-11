// Recorrido público (sin sesión) en escritorio y celular.
import { api, browser, overflow, page, record, shot, visit } from "./lib.mjs"

const A = "Público"
const b = await browser()
const leagues = (await api("/leagues")).body
const byName = (n) => leagues.find((l) => l.name === n)
const done = byName("Liga lunes 2da fuerza")
const playoff = byName("Liga domingo 1ra fuerza")
const mid = byName("Liga domingo 2da fuerza")
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Monterrey" })
const days = (await api(`/matches?from=${today.slice(0, 8)}01&to=${today}`)).body
const validated = days.filter((m) => m.status === "validado")
const someMatch = validated.at(-1)
const upcoming = (await api(`/matches?date=${today}`)).body[0]
const teamsOf = (await api(`/seasons/${days[0].seasonId}`)).body.teams
const team = teamsOf[0]
const roster = (await api(`/season-teams/${team.id}/roster`)).body
const player = roster[0]

const routes = [
  ["Portada", "/"],
  ["Ligas", "/ligas"],
  ["Liga terminada: tabla", `/ligas/${done.id}?tab=tabla`],
  ["Liga terminada: liguilla y campeón", `/ligas/${done.id}?tab=liguilla`],
  ["Liga en liguilla: bracket", `/ligas/${playoff.id}?tab=liguilla`],
  ["Liga en curso: tabla", `/ligas/${mid.id}?tab=tabla`],
  ["Liga en curso: jornadas", `/ligas/${mid.id}?tab=jornadas`],
  ["Liga en curso: estadísticas", `/ligas/${mid.id}?tab=estadisticas`],
  ["Liga en curso: equipos", `/ligas/${mid.id}?tab=equipos`],
  ["Liga en curso: reglas", `/ligas/${mid.id}?tab=reglas`],
  ["Partido jugado", `/partidos/${someMatch.id}`],
  ["Partido de hoy (programado)", upcoming ? `/partidos/${upcoming.id}` : null],
  ["Equipo", `/equipos/${team.teamId ?? team.id}`],
  ["Jugador", `/jugadores/${player.playerId}`],
  ["Calendario", "/calendario"],
  ["En vivo", "/en-vivo"],
  ["Sedes", "/sedes"],
  ["Aviso de privacidad", "/privacidad"],
  ["Login", "/login"],
  ["Registro", "/registro"],
  ["Recuperar contraseña", "/recuperar"],
]

for (const [label, size] of [["escritorio", { width: 1280, height: 900 }], ["celular", { width: 390, height: 844, mobile: true }]]) {
  const p = await page(b, size)
  for (const [name, path] of routes) {
    if (!path) {
      record(A, `${name} (${label})`, "aviso", "sin datos para probar")
      continue
    }
    try {
      const r = await visit(p, path)
      const ov = await overflow(p)
      const problems = [...r.errors]
      if (r.status >= 400) problems.push(`HTTP ${r.status}`)
      if (/Application error|Unhandled Runtime Error|Something went wrong|Error inesperado/i.test(r.text)) problems.push("pantalla de error")
      if (/no encontr/i.test(r.text) && !name.includes("privacidad")) problems.push("dice 'no encontrado'")
      if (ov > 2) problems.push(`desborde horizontal de ${ov}px`)
      const slow = r.ms > 4000 ? ` lento: ${r.ms} ms` : ""
      record(A, `${name} (${label})`, problems.length ? "falla" : slow ? "aviso" : "ok", problems.length ? problems.join("; ") : `${r.ms} ms${slow}`)
      if (label === "celular" || problems.length) await shot(p, `pub-${label}-${name.replace(/[^\w]+/g, "-")}`)
    } catch (e) {
      record(A, `${name} (${label})`, "falla", String(e).slice(0, 200))
    }
  }
  await p.context().close()
}
await b.close()
