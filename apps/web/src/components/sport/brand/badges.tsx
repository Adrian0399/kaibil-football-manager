import { GavelIcon, ShieldIcon, ShirtIcon, UserRoundIcon, WrenchIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Surface } from "@/components/demo/data"

/** Modalidad de juego: 5v5, 7v7, 11v11… */
export function ModalityBadge({ modality, className }: { modality: string; className?: string }) {
  const [a, b] = modality.split("v")
  return (
    <span
      className={cn(
        "font-display inline-flex items-center rounded-md bg-brand px-2 py-0.5 text-base leading-none font-black text-brand-contrast tabular-nums",
        className,
      )}
      title={`Fútbol ${a} contra ${b}`}
    >
      {a}
      <span className="px-0.5 opacity-60">v</span>
      {b}
    </span>
  )
}

const surfaceStyles: Record<Surface, { label: string; className: string }> = {
  sintetico: { label: "Pasto sintético", className: "bg-emerald-600/12 text-emerald-700 ring-emerald-600/30 dark:text-emerald-400" },
  natural: { label: "Pasto natural", className: "bg-lime-600/12 text-lime-700 ring-lime-600/30 dark:text-lime-400" },
  cemento: { label: "Cemento", className: "bg-stone-500/15 text-stone-700 ring-stone-500/30 dark:text-stone-300" },
  duela: { label: "Duela", className: "bg-amber-600/12 text-amber-800 ring-amber-600/30 dark:text-amber-400" },
}

/** Tipo de superficie de la cancha. */
export function SurfaceBadge({ surface, className }: { surface: Surface; className?: string }) {
  const s = surfaceStyles[surface]
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", s.className, className)}>
      {s.label}
    </span>
  )
}

export type Role = "admin" | "arbitro" | "dt" | "jugador" | "asistente"

const roles: Record<Role, { label: string; icon: typeof ShieldIcon; className: string }> = {
  admin: { label: "Administrador", icon: ShieldIcon, className: "bg-brand text-brand-contrast" },
  arbitro: { label: "Árbitro", icon: GavelIcon, className: "bg-foreground text-background" },
  dt: { label: "Director técnico", icon: ShirtIcon, className: "bg-pop text-pop-contrast" },
  jugador: { label: "Jugador", icon: UserRoundIcon, className: "bg-muted text-foreground ring-1 ring-inset ring-foreground/10" },
  asistente: { label: "Asistente", icon: WrenchIcon, className: "bg-muted text-muted-foreground ring-1 ring-inset ring-foreground/10" },
}

/** Rol del usuario dentro de la instancia. */
export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const r = roles[role]
  const Icon = r.icon
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", r.className, className)}>
      <Icon className="size-3" />
      {r.label}
    </span>
  )
}
