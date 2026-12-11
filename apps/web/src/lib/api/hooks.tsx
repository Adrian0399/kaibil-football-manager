"use client"

import { keepPreviousData, QueryClient, QueryClientProvider, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { toast } from "sonner"
import type { MatchStatus } from "@/components/sport/matches/match-status-badge"
import { ApiError, api, errorMessage } from "./client"
import type { ApiMatchStatus, Instance, NotificationRow, Page, Role, SessionUser } from "./types"

// ---------------------------------------------------------------- proveedor

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: true,
            // No reintentar errores de permisos o datos: solo fallas de red o del servidor
            retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
          },
        },
      }),
  )
  return (
    <QueryClientProvider client={client}>
      <Realtime />
      <InstanceBrand />
      {children}
    </QueryClientProvider>
  )
}

/** Lo que depende del resultado de un partido. Solo se vuelven a pedir las consultas que están en pantalla. */
const MATCH_DEPENDENT: QueryKey[] = [["matches"], ["standings"], ["stats"], ["bracket"], ["rounds"]]

/**
 * Tiempo real (Socket.IO). La API solo avisa qué partido cambió; aquí se vuelven a pedir los datos por REST.
 * Los avisos seguidos (un gol, luego la tarjeta) se juntan para no repetir consultas.
 * Al reconectar se refresca todo lo de partidos por si algo cambió mientras no había señal.
 */
function Realtime() {
  const qc = useQueryClient()
  useEffect(() => {
    let socket: import("socket.io-client").Socket | undefined
    let closed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const pending = new Set<string>()
    const flush = () => {
      timer = undefined
      for (const id of pending) void qc.invalidateQueries({ queryKey: ["match", id] })
      pending.clear()
      for (const key of MATCH_DEPENDENT) void qc.invalidateQueries({ queryKey: key })
    }
    void import("socket.io-client").then(({ io }) => {
      if (closed) return
      // Mismo origen: el front reenvía /api a la API (rewrites en desarrollo, Caddy en producción)
      socket = io({ path: "/api/socket.io", addTrailingSlash: false, withCredentials: true })
      socket.on("match", ({ id }: { id: string }) => {
        pending.add(id)
        timer ??= setTimeout(flush, 300)
      })
      socket.io.on("reconnect", () => {
        void qc.invalidateQueries({ queryKey: ["match"] })
        for (const key of MATCH_DEPENDENT) void qc.invalidateQueries({ queryKey: key })
      })
    })
    return () => {
      closed = true
      clearTimeout(timer)
      socket?.close()
    }
  }, [qc])
  return null
}

const noop = () => () => {}
/**
 * false durante la hidratación, true después. Las partes de la página que llegan en streaming pueden hidratarse
 * cuando los datos ya están en caché; si se pintaran de inmediato no coincidirían con el HTML del servidor.
 */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}

/**
 * GET con caché. `null` como ruta = no consultar todavía.
 * `keepPrevious`: mientras llega la consulta nueva (otro mes, otro filtro) se siguen mostrando los datos anteriores.
 */
export function useApi<T>(key: QueryKey, path: string | null, opts: { refetchInterval?: number; enabled?: boolean; keepPrevious?: boolean } = {}) {
  const hydrated = useHydrated()
  const q = useQuery<T>({ queryKey: key, queryFn: ({ signal }) => api<T>(path!, { signal }), enabled: !!path && opts.enabled !== false, refetchInterval: opts.refetchInterval, placeholderData: opts.keepPrevious ? keepPreviousData : undefined })
  return hydrated ? q : { ...q, data: undefined, error: null, isLoading: true }
}

/**
 * Ejecuta una acción, muestra el resultado y refresca lo que depende de ella.
 * Devuelve el resultado o `undefined` si falló (el error ya se mostró).
 */
export function useAct() {
  const qc = useQueryClient()
  return useCallback(
    async <T,>(fn: () => Promise<T>, opts: { success?: string; invalidate?: QueryKey[]; onFields?: (f: Record<string, string>) => void } = {}): Promise<T | undefined> => {
      try {
        const r = await fn()
        if (opts.success) toast.success(opts.success)
        await Promise.all((opts.invalidate ?? [[]]).map((k) => qc.invalidateQueries({ queryKey: k })))
        return r
      } catch (e) {
        if (e instanceof ApiError && e.fields && opts.onFields) opts.onFields(e.fields)
        toast.error(errorMessage(e))
        return undefined
      }
    },
    [qc],
  )
}

// ---------------------------------------------------------------- instancia y sesión

export function useInstance() {
  return useApi<Instance>(["instance"], "/instance", { enabled: true })
}

export type Session = { user: SessionUser | null; role: Role | "publico"; loading: boolean; refresh: () => Promise<unknown> }
const SessionContext = createContext<Session | null>(null)

/** Sesión actual. Sin cuenta: rol "publico". */
export function SessionProvider({ children }: { children: ReactNode }) {
  const q = useQuery<SessionUser | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<SessionUser>("/auth/me")
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // Intenta renovar con el refresh token antes de darse por vencido
          const ok = await fetch("/api/auth/refresh", { method: "POST" }).then((r) => r.ok, () => false)
          if (ok) return api<SessionUser>("/auth/me")
          return null
        }
        throw e
      }
    },
    staleTime: 60_000,
  })
  const hydrated = useHydrated()
  const user = hydrated ? (q.data ?? null) : null
  const value: Session = { user, role: user?.activeRole ?? "publico", loading: !hydrated || q.isLoading, refresh: q.refetch }
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error("useSession requiere <SessionProvider>")
  return ctx
}

export function useNotifications(enabled: boolean) {
  return useApi<Page<NotificationRow> & { unread: number }>(["notifications"], enabled ? "/notifications" : null, { refetchInterval: 60_000 })
}

// ---------------------------------------------------------------- marca de la instancia

const PRESETS: Record<string, string> = { "#d7182a": "rojo", "#0c8a3e": "verde", "#1d4ed8": "azul", "#4b5563": "gris", "#f5c400": "amarillo" }

function mix(hex: string, target: number, amount: number) {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (target - v) * amount))
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`
}

/** Aplica el color del dueño: un tema predefinido si coincide, si no, variables calculadas. */
function InstanceBrand() {
  const { data } = useInstance()
  const color = data?.setupDone ? data.color.toLowerCase() : undefined
  useEffect(() => {
    if (!color) return
    const root = document.documentElement
    const preset = PRESETS[color]
    if (preset) {
      root.setAttribute("data-brand", preset)
      for (const v of ["--brand", "--brand-deep", "--brand-contrast", "--brand-soft"]) root.style.removeProperty(v)
      return
    }
    const n = parseInt(color.slice(1), 16)
    const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
    root.style.setProperty("--brand", color)
    root.style.setProperty("--brand-deep", mix(color, 0, 0.6))
    root.style.setProperty("--brand-contrast", lum > 0.6 ? "#111111" : "#ffffff")
    root.style.setProperty("--brand-soft", `${color}26`)
  }, [color])
  return null
}

// ---------------------------------------------------------------- utilidades de presentación

/** Estados de la API → estados del componente de la UI. */
export function uiStatus(s: ApiMatchStatus): MatchStatus {
  const map: Record<ApiMatchStatus, MatchStatus> = {
    programado: "programado",
    reprogramado: "reprogramado",
    en_vivo: "en-vivo",
    medio_tiempo: "medio-tiempo",
    finalizado: "finalizado",
    validado: "validado",
    suspendido: "suspendido",
    cancelado: "cancelado",
    forfeit: "forfeit",
  }
  return map[s]
}

/** Equipo de la API → forma que usan los componentes de la UI (Crest, TeamBadge…). */
export const toTeam = (t: { id: string; name: string; short: string; primaryColor: string; secondaryColor: string }) => ({ id: t.id, name: t.name, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor })

export const isLive = (s: ApiMatchStatus) => s === "en_vivo" || s === "medio_tiempo"
export const isClosed = (s: ApiMatchStatus) => s === "validado" || s === "forfeit"

const mxnFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })
/** Centavos → "$1,800" */
export const money = (cents: number) => mxnFormat.format(cents / 100)

export const ROLE_LABELS: Record<Role, string> = { admin: "Administrador", arbitro: "Árbitro", asistente: "Capturista", dt: "Director técnico", delegado: "Delegado", jugador: "Jugador", soporte: "Soporte" }
