"use client"

import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { MatchRow } from "@/components/sport/matches/match-row"
import { isLive, toTeam, uiStatus } from "@/lib/api/hooks"
import type { ApiMatchStatus, TeamMini } from "@/lib/api/types"

/** Hora actual que se actualiza cada `interval` ms (relojes en vivo). 0 hasta montar. */
export function useNow(interval = 1000) {
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, interval)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [interval])
  return now
}

/** Fecha local de hoy (YYYY-MM-DD). Vacía hasta montar. */
export function useToday() {
  const now = useNow(60_000)
  if (!now) return ""
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** Minuto de juego a partir del periodo y su inicio. */
export function liveMinute(period: string, startedAt: string | null, half: number, now: number) {
  if (period === "MT") return half
  if (period === "fin") return half * 2
  if (!startedAt || !now) return period === "2T" ? half + 1 : 1
  const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60_000)) + 1
  return period === "2T" ? Math.min(half + elapsed, half * 2) : Math.min(elapsed, half)
}

/** Reloj mm:ss del periodo actual. */
export function clockLabel(period: string, startedAt: string | null, half: number, now: number) {
  if (period === "MT") return { clock: `${half}:00`, period: "Medio tiempo" }
  if (period === "fin") return { clock: `${half * 2}:00`, period: "Final" }
  if (period === "previo") return { clock: "00:00", period: "Por iniciar" }
  const base = period === "2T" ? half * 60 : 0
  const secs = startedAt && now ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0
  const total = Math.min(base + secs, base + half * 60)
  return { clock: `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`, period }
}

export type RowMatch = {
  id: string
  home: TeamMini
  away: TeamMini
  homeGoals: number
  awayGoals: number
  status: ApiMatchStatus
  time: string | null
  date?: string | null
  field: string | null
  period?: string
  periodStartedAt?: string | null
}

/** Fila de partido enlazada a su página. */
export function LinkedMatchRow({ match, href, half = 25 }: { match: RowMatch; href?: string; half?: number }) {
  const now = useNow(15_000)
  const started = !["programado", "reprogramado", "suspendido", "cancelado"].includes(match.status)
  return (
    <Link href={href ?? `/partidos/${match.id}`} className="block">
      <MatchRow
        home={toTeam(match.home)}
        away={toTeam(match.away)}
        homeGoals={started ? match.homeGoals : undefined}
        awayGoals={started ? match.awayGoals : undefined}
        status={uiStatus(match.status)}
        minute={isLive(match.status) ? liveMinute(match.period ?? "1T", match.periodStartedAt ?? null, half, now) : undefined}
        time={match.time ?? "Por definir"}
        field={match.field ?? "Cancha por definir"}
      />
    </Link>
  )
}

export function MatchList({ matches, empty, hrefFor }: { matches: RowMatch[]; empty?: ReactNode; hrefFor?: (m: RowMatch) => string }) {
  if (!matches.length) return <>{empty}</>
  return (
    <div className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {matches.map((m) => (
        <LinkedMatchRow key={m.id} match={m} href={hrefFor?.(m)} />
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Pestañas enlazadas a la URL (?tab=), para poder compartir el enlace. */
export function UrlTabs({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <div role="tablist" className="inline-flex gap-1 border-b">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={t.id === active}
            onClick={() => onChange(t.id)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50", t.id === active ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** "Martes, 10 de noviembre" a partir de YYYY-MM-DD, sin zona horaria. */
export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  if (!iso) return "Por definir"
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]
  const s = new Date(y, m - 1, d).toLocaleDateString("es-MX", opts)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function timeAgo(at: string | number, now: number) {
  const ms = typeof at === "string" ? new Date(at).getTime() : at
  const s = Math.max(0, Math.floor((now - ms) / 1000))
  if (s < 60) return "hace un momento"
  const m = Math.floor(s / 60)
  if (m < 60) return `hace ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? "ayer" : `hace ${d} días`
}

/** Selector de opciones en forma de chips. */
export function Chips<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={cn("rounded-full px-3 py-1 text-sm", value === o.id ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Acciones de la bitácora en lenguaje claro. */
export const ACTION_LABELS: Record<string, string> = {
  configuro_instancia: "configuró la instancia",
  actualizo_configuracion: "actualizó la configuración",
  actualizo_usuario: "cambió roles o estado de una cuenta",
  actualizo_perfil: "actualizó su perfil",
  invito: "envió una invitación",
  acepto_invitacion: "creó su cuenta con invitación",
  cancelo_invitacion: "canceló una invitación",
  bloqueo_por_intentos: "quedó bloqueado por intentos fallidos",
  reuso_de_token: "posible robo de sesión: se cerraron sus sesiones",
  restablecio_contrasena: "restableció su contraseña",
  cambio_de_contrasena: "cambió su contraseña",
  firmo_cedula: "firmó una cédula",
  corrigio_resultado: "corrigió un resultado",
  reprogramo_partido: "reprogramó un partido",
  captura_rapida: "capturó un resultado",
  forfeit: "registró una no presentación",
  genero_calendario: "generó un calendario",
  publico_calendario: "publicó un calendario",
  valido_jugador: "validó a un jugador",
  transfirio_jugador: "transfirió a un jugador",
  sanciono: "aplicó una sanción",
  levanto_sancion: "levantó una sanción",
  ajuste_tabla: "ajustó puntos en la tabla",
  registro_pago: "registró un pago",
  cancelo_cargo: "canceló un cargo",
  cargo: "agregó un cargo",
  campeon: "coronó al campeón",
  cerro_temporada: "cerró una temporada",
}
