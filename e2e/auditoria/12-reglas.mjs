import { api, apiLogin, record, WEB } from "./lib.mjs"
const A = "Reglas de negocio"
const admin = await apiLogin("adrian.olvera@lastkt.mx")
const leagues = (await api("/leagues")).body
const seasonOf = async (name) => { const l = leagues.find((x) => x.name === name); const d = (await api(`/leagues/${l.id}`)).body; return (d.currentSeason ?? d.seasons[0]).id }
// 5.1 un jugador, un equipo por liga
const sid = await seasonOf("Liga domingo 2da fuerza")
const teams = (await api(`/seasons/${sid}`)).body.teams
const r0 = (await api(`/season-teams/${teams[0].id}/roster`)).body
const dup = await api(`/season-teams/${teams[1].id}/roster`, { method: "POST", cookie: admin, body: { playerId: r0[1].playerId, number: 55 } })
record(A, "5.1 Un jugador no puede estar en dos equipos de la misma liga", dup.status === 409 ? "ok" : "falla", `${dup.status} ${dup.body?.error?.message ?? ""}`)
// 5.6 cupos y lista de espera (liga de 16/16)
const sid2 = await seasonOf("Liga viernes 2da fuerza")
const extra = await api(`/seasons/${sid2}/teams`, { method: "POST", cookie: admin, body: { team: { name: "Equipo Extra Prueba", short: "EXP", primaryColor: "#123456", secondaryColor: "#ffffff" } } })
record(A, "5.6 Liga llena: inscribir otro equipo", extra.status >= 400 || extra.body?.status === "lista_espera" ? "ok" : "falla", `${extra.status} ${extra.body?.status ?? extra.body?.error?.message ?? ""}`)
// 5.3 descansos (BYE) en liga impar
const sid3 = await seasonOf("Liga domingo 3ra fuerza")
const rounds = (await api(`/seasons/${sid3}/rounds`)).body
record(A, "5.3 Liga impar (19 equipos): un descanso por jornada", rounds.every((r) => r.byeSeasonTeamId) ? "ok" : "falla", `${rounds.filter((r) => r.byeSeasonTeamId).length}/${rounds.length} jornadas con descanso`)
// 4.9 tabla jornada a jornada y desempates
const st = await api(`/seasons/${sid}/standings?round=5`)
record(A, "4.9 Tabla de una jornada pasada", st.status === 200 && st.body.rows?.length === 24 ? "ok" : "falla", `${st.status}, ${st.body.rows?.length} equipos`)
// Suspendido no aparece elegible
const susp = (await api(`/seasons/${sid}/sanctions?active=true`, { cookie: admin })).body
if (susp.length) {
  const s = susp[0]
  const upcoming = (await api(`/matches?seasonTeamId=${s.seasonTeamId}&status=programado`)).body[0]
  const d = (await api(`/matches/${upcoming.id}`, { cookie: admin })).body
  const side = d.homeId === s.seasonTeamId ? "home" : "away"
  const e = d.eligible[side].find((x) => x.playerId === s.playerId)
  record(A, "4.11 Suspendido sale bloqueado en el pase de lista", e && !e.eligible ? "ok" : "falla", e ? `${e.name}: ${e.reason}` : "no está en la lista")
}
// Seguridad: encabezados
const h = await fetch(`${WEB}/`)
const hh = Object.fromEntries(["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy"].map((k) => [k, h.headers.get(k)]))
const missing = Object.entries(hh).filter(([, v]) => !v).map(([k]) => k)
record("Seguridad", "Encabezados de seguridad del sitio", missing.length ? "aviso" : "ok", missing.length ? `faltan: ${missing.join(", ")} (en producción los puede poner Caddy)` : "")
const login = await fetch(`${WEB}/api/auth/login`, { method: "POST", headers: { origin: WEB, "content-type": "application/json" }, body: JSON.stringify({ identifier: "adrian.olvera@lastkt.mx", password: "demo1234" }) })
const ck = login.headers.getSetCookie().join(" | ")
record("Seguridad", "Cookies de sesión HttpOnly y SameSite", /HttpOnly/i.test(ck) && /SameSite/i.test(ck) ? "ok" : "falla", ck.replace(/=[^;]+;/g, "=…;").slice(0, 200))
for (const path of ["/laboratorio", "/catalogo"]) {
  const r = await fetch(`${WEB}${path}`)
  record("Seguridad", `Página interna ${path} visible al público`, r.status === 404 ? "ok" : "falla", `HTTP ${r.status}: debe quitarse del build de producción`)
}
