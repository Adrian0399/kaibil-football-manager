import { HouseIcon, LightbulbIcon, LightbulbOffIcon } from "lucide-react"
import type { Field } from "@/components/demo/data"
import { ModalityBadge, SurfaceBadge } from "@/components/sport/brand/badges"

const surfaceBg: Record<Field["surface"], string> = {
  sintetico: "bg-emerald-700",
  natural: "bg-lime-700",
  cemento: "bg-stone-500",
  duela: "bg-amber-700",
}

/** Cancha dentro de una sede: superficie, modalidades, iluminación y techo. */
export function FieldCard({ field }: { field: Field }) {
  return (
    <article className="flex gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <div className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-md ${surfaceBg[field.surface]}`}>
        <svg viewBox="0 0 64 80" className="absolute inset-0 size-full" aria-hidden>
          <g fill="none" stroke="rgb(255 255 255 / 0.6)" strokeWidth="1.5">
            <rect x="4" y="4" width="56" height="72" />
            <line x1="4" y1="40" x2="60" y2="40" />
            <circle cx="32" cy="40" r="8" />
            <rect x="20" y="4" width="24" height="10" />
            <rect x="20" y="66" width="24" height="10" />
          </g>
        </svg>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <h4 className="font-display text-xl leading-none font-bold">{field.name}</h4>
        <SurfaceBadge surface={field.surface} />
        <div className="flex flex-wrap items-center gap-1.5">
          {field.modalities.map((m) => (
            <ModalityBadge key={m} modality={m} className="text-sm" />
          ))}
        </div>
        <div className="flex gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            {field.lights ? <LightbulbIcon className="size-3.5" /> : <LightbulbOffIcon className="size-3.5" />}
            {field.lights ? "Con luz" : "Sin luz"}
          </span>
          {field.roofed && (
            <span className="flex items-center gap-1">
              <HouseIcon className="size-3.5" /> Techada
            </span>
          )}
        </div>
      </div>
    </article>
  )
}
