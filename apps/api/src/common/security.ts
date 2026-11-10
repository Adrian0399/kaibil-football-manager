import type { FastifyInstance } from "fastify"
import { AppError } from "./errors"

/**
 * Defensa CSRF además de SameSite=Lax: toda petición que modifica datos debe venir del origen del front.
 * Los navegadores siempre mandan Origin en POST/PATCH/DELETE entre sitios.
 */
export function originCheck(app: FastifyInstance, allowed: string) {
  const ok = new URL(allowed).origin
  app.addHook("onRequest", async (req) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return
    const origin = req.headers.origin
    if (origin && origin !== ok) throw new AppError(403, "origen_no_permitido", "Origen no permitido")
  })
}

/**
 * Límite de peticiones por IP para rutas sensibles (login, códigos, registro).
 * En memoria: suficiente para una instancia de un solo proceso (ROADMAP 8.1).
 */
export function rateLimit(app: FastifyInstance, opts: { prefix: string[]; max: number; windowMs: number }) {
  const hits = new Map<string, { n: number; until: number }>()
  app.addHook("onRequest", async (req) => {
    if (req.method === "GET" || !opts.prefix.some((p) => req.url.startsWith(p))) return
    const now = Date.now()
    const key = `${req.ip}|${req.url.split("?")[0]}`
    const h = hits.get(key)
    if (!h || h.until < now) {
      hits.set(key, { n: 1, until: now + opts.windowMs })
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.until < now) hits.delete(k)
      return
    }
    h.n++
    if (h.n > opts.max) throw new AppError(429, "demasiadas_peticiones", "Demasiados intentos. Espera un momento.")
  })
}
