import { cn } from "@/lib/utils"
import type { Team } from "@/components/demo/data"
import { Crest } from "./crest"

const sizes = {
  sm: { crest: "size-5", text: "text-sm font-medium" },
  md: { crest: "size-8", text: "text-base font-semibold" },
  lg: { crest: "size-12", text: "font-display text-2xl font-bold leading-none" },
}

/** Escudo + nombre del equipo en línea. Úsalo en listas, tablas y menciones. */
export function TeamBadge({
  team,
  size = "md",
  short,
  className,
}: {
  team: Team
  size?: keyof typeof sizes
  /** Muestra la abreviatura en lugar del nombre */
  short?: boolean
  className?: string
}) {
  const s = sizes[size]
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <Crest initials={team.short} primary={team.primary} secondary={team.secondary} title={team.name} className={s.crest} />
      <span className={cn("truncate", s.text)}>{short ? team.short : team.name}</span>
    </span>
  )
}
