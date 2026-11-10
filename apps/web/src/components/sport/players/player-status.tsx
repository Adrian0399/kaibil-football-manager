import { cn } from "@/lib/utils"
import type { PlayerStatus } from "@/components/demo/data"

const styles: Record<PlayerStatus, { label: string; className: string; dot: string }> = {
  activo: { label: "Activo", className: "text-emerald-700 dark:text-emerald-400", dot: "bg-emerald-500" },
  suspendido: { label: "Suspendido", className: "text-red-700 dark:text-red-400", dot: "bg-red-500" },
  lesionado: { label: "Lesionado", className: "text-amber-700 dark:text-amber-400", dot: "bg-amber-500" },
  pendiente: { label: "Por validar", className: "text-muted-foreground", dot: "bg-muted-foreground" },
}

/** Estado del jugador en el plantel. Un suspendido no aparece como elegible en la cédula. */
export function PlayerStatusBadge({ status, className }: { status: PlayerStatus; className?: string }) {
  const s = styles[status]
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", s.className, className)}>
      <span className={cn("size-2 rounded-full", s.dot)} />
      {s.label}
    </span>
  )
}
