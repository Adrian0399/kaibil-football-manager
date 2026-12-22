// Carga: muchos visitantes leyendo a la vez y cientos de pantallas conectadas al tiempo real.
// Mide directo contra la API (:4000) y a través del front (:3000). Es un entorno de desarrollo:
// los números sirven para comparar y detectar cuellos de botella, no como capacidad de producción.
import { createRequire } from "node:module"
import { api, apiLogin, browser, ESCRITORIO, evidencia, HOY, mostrar, pagina, verificar, WEB } from "./lib.mjs"

const API = process.env.API_DIRECT ?? "http://localhost:4000"
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url))
const { io } = require("socket.io-client")

const ev = evidencia("carga", { titulo: "Carga y tiempo real", cuenta: "Visitantes anónimos simulados y el administrador", dispositivo: "Peticiones simultáneas desde esta Mac (entorno de desarrollo)" })
const b = await browser()
const p = await pagina(b, ESCRITORIO)

const leagues = (await api("/leagues")).body
const mid = leagues.find((l) => l.name === "Liga domingo 2da fuerza")
const d = (await api(`/leagues/${mid.id}`)).body
const sid = (d.currentSeason ?? d.seasons.at(-1)).id
const paths = ["/leagues", `/leagues/${mid.id}`, `/seasons/${sid}/standings`, `/seasons/${sid}/rounds`, `/seasons/${sid}/stats`, `/matches?date=${HOY}`]

const pct = (xs, q) => xs[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0
async function carga(base, usuarios, segundos) {
  const lat = []
  let errores = 0
  const fin = Date.now() + segundos * 1000
  await Promise.all(
    Array.from({ length: usuarios }, async (_, u) => {
      let i = u
      while (Date.now() < fin) {
        const t0 = performance.now()
        try {
          const r = await fetch(`${base}${paths[i++ % paths.length]}`, { headers: { origin: WEB } })
          await r.arrayBuffer()
          if (r.status >= 400) errores++
        } catch {
          errores++
        }
        lat.push(performance.now() - t0)
      }
    }),
  )
  lat.sort((a, c) => a - c)
  return { usuarios, peticiones: lat.length, rps: Math.round(lat.length / segundos), p50: Math.round(pct(lat, 0.5)), p95: Math.round(pct(lat, 0.95)), p99: Math.round(pct(lat, 0.99)), max: Math.round(lat.at(-1) ?? 0), errores }
}
const fila = (r) => [`${r.usuarios} usuarios a la vez`, `${r.rps} pet/s · p50 ${r.p50} ms · p95 ${r.p95} ms · p99 ${r.p99} ms · máx ${r.max} ms · ${r.errores} errores de ${r.peticiones}`, r.errores === 0 && r.p95 < 2000]

await ev.flujo("Lectura pública simultánea (día de partidos)", p, async (paso) => {
  for (const [base, label] of [
    [API, "directo a la API"],
    [`${WEB}/api`, "a través del front (Next en modo desarrollo)"],
  ]) {
    await paso(`20 s por nivel, ${label}`, async () => {
      const res = []
      for (const n of [25, 50, 100]) res.push(await carga(base, n, 20))
      await mostrar(p, `Carga de lectura ${label}`, [["Mezcla", paths.join(", "), undefined], ...res.map(fila)], "Criterio: sin errores y el 95 % de las respuestas en menos de 2 s")
      verificar(res.every((r) => r.errores === 0 && r.p95 < 2000), "hubo errores o respuestas lentas")
      return res.map((r) => `${r.usuarios}: ${r.rps} pet/s, p95 ${r.p95} ms`).join(" | ")
    })
  }
})

await ev.flujo("Tiempo real con cientos de pantallas abiertas", p, async (paso) => {
  const N = 300
  const sockets = []
  await paso(`Conecta ${N} pantallas al tiempo real`, async () => {
    const t0 = performance.now()
    await Promise.all(
      Array.from({ length: N }, () => new Promise((ok, ko) => {
        const s = io(API, { path: "/socket.io", transports: ["websocket"], reconnection: false, timeout: 15000 })
        s.on("connect", () => ok())
        s.on("connect_error", ko)
        sockets.push(s)
      })),
    )
    const ms = Math.round(performance.now() - t0)
    await mostrar(p, "Conexiones de tiempo real", [["Pantallas conectadas", `${sockets.filter((s) => s.connected).length} de ${N}`, sockets.every((s) => s.connected)], ["Tiempo para conectarlas todas", `${ms} ms`, undefined]])
    verificar(sockets.every((s) => s.connected), "no se conectaron todas")
  })
  await paso("Un cambio en un partido llega a todas (5 rondas)", async () => {
    const admin = await apiLogin("adrian.olvera@lastkt.mx")
    const m = (await api(`/matches?from=${HOY}&to=2027-02-15&status=programado`)).body.find((x) => x.date > HOY)
    const det = (await api(`/matches/${m.id}`, { cookie: admin })).body
    const ids = (det.eligible?.home ?? []).filter((x) => x.eligible).map((x) => x.playerId).slice(0, 7)
    const filas = []
    for (let ronda = 1; ronda <= 5; ronda++) {
      const tiempos = []
      const t0 = performance.now()
      const llegaron = Promise.all(sockets.map((s) => new Promise((ok) => {
        const h = (e) => {
          if (e.id !== m.id) return
          s.off("match", h)
          tiempos.push(performance.now() - t0)
          ok()
        }
        s.on("match", h)
      })))
      // Un cambio real en el partido: la alineación del local (la API avisa a todas las pantallas)
      const r = await api(`/matches/${m.id}/lineup`, { method: "PUT", cookie: admin, body: { seasonTeamId: det.homeId, starters: ids.slice(0, 5 + (ronda % 3)) } })
      if (r.status >= 300) throw new Error(`PUT lineup ${r.status}: ${JSON.stringify(r.body).slice(0, 120)}`)
      await Promise.race([llegaron, new Promise((x) => setTimeout(x, 10000))])
      tiempos.sort((a, c) => a - c)
      filas.push([`Ronda ${ronda}`, `${tiempos.length} de ${N} recibieron el aviso · p50 ${Math.round(pct(tiempos, 0.5))} ms · máx ${Math.round(tiempos.at(-1) ?? 0)} ms`, tiempos.length === N && (tiempos.at(-1) ?? 99999) < 3000])
    }
    await mostrar(p, `Aviso de tiempo real a ${N} pantallas`, filas, "Criterio: llega a todas en menos de 3 s (incluye el tiempo de guardar el cambio)")
    verificar(filas.every((f) => f[2]), "el aviso no llegó a todas a tiempo")
  })
  for (const s of sockets) s.close()
})
ev.cerrar()
await b.close()
