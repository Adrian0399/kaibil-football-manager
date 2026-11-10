import { cn } from "@/lib/utils"

/** Cupos de una temporada: cada casilla es un lugar para un equipo. */
export function CapacityMeter({ taken, total, label = "Equipos inscritos", note }: { taken: number; total: number; label?: string; note?: string }) {
  const full = taken >= total
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="font-display text-2xl leading-none font-black tabular-nums">
          {taken}
          <span className="text-muted-foreground">/{total}</span>
        </span>
      </div>
      <div className="flex gap-1" role="meter" aria-valuenow={taken} aria-valuemin={0} aria-valuemax={total} aria-label={label}>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn("h-3 flex-1 rounded-sm", i < taken ? (full ? "bg-pop" : "bg-brand") : "bg-muted")}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{note ?? (full ? "Cupo lleno. Los nuevos equipos entran a lista de espera." : `${total - taken} lugares disponibles`)}</p>
    </div>
  )
}
