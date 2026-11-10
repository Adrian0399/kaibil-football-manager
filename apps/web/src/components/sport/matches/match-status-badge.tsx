import { cn } from "@/lib/utils"

export type MatchStatus =
  | "programado"
  | "en-vivo"
  | "medio-tiempo"
  | "penales"
  | "finalizado"
  | "validado"
  | "suspendido"
  | "reprogramado"
  | "forfeit"
  | "cancelado"

const styles: Record<MatchStatus, { label: string; className: string; live?: boolean }> = {
  programado: { label: "Programado", className: "bg-muted text-muted-foreground" },
  "en-vivo": { label: "En vivo", className: "bg-brand text-brand-contrast", live: true },
  "medio-tiempo": { label: "Medio tiempo", className: "bg-brand-soft text-foreground ring-1 ring-inset ring-brand/40" },
  penales: { label: "Penales", className: "bg-pop text-pop-contrast", live: true },
  finalizado: { label: "Final", className: "bg-foreground text-background" },
  validado: { label: "Validado", className: "bg-emerald-600 text-white" },
  suspendido: { label: "Suspendido", className: "bg-amber-500 text-black" },
  reprogramado: { label: "Reprogramado", className: "bg-sky-600 text-white" },
  forfeit: { label: "No se presentó", className: "bg-red-600/15 text-red-700 ring-1 ring-inset ring-red-600/30 dark:text-red-400" },
  cancelado: { label: "Cancelado", className: "bg-muted text-muted-foreground line-through" },
}

/** Estado del partido. Sigue el flujo del roadmap: programado → en vivo → final → validado. */
export function MatchStatusBadge({ status, minute, className }: { status: MatchStatus; minute?: number; className?: string }) {
  const s = styles[status]
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap", s.className, className)}>
      {s.live && <span className="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" />}
      {s.label}
      {minute !== undefined && s.live && <span className="tabular-nums">{minute}&apos;</span>}
    </span>
  )
}
