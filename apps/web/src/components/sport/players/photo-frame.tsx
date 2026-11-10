import { cn } from "@/lib/utils"
import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"

type PhotoFrameProps = {
  name: string
  number?: number
  photo?: string
  team?: Team
  size?: "sm" | "md" | "lg"
  className?: string
}

function Silhouette() {
  return (
    <svg viewBox="0 0 200 250" className="absolute inset-x-0 bottom-0 h-[88%] w-full" aria-hidden>
      <circle cx="100" cy="78" r="40" fill="rgb(255 255 255 / 0.22)" />
      <path d="M22 250 C26 168 62 134 100 134 C138 134 174 168 178 250 Z" fill="rgb(255 255 255 / 0.22)" />
    </svg>
  )
}

const sizes = {
  sm: { frame: "w-24", number: "text-6xl", crest: "size-9 -bottom-2 -left-2" },
  md: { frame: "w-44", number: "text-[7rem]", crest: "size-14 -bottom-3 -left-3" },
  lg: { frame: "w-60", number: "text-[9.5rem]", crest: "size-18 -bottom-4 -left-4" },
}

/** Marco de foto de jugador con corte diagonal, dorsal de fondo y escudo del equipo. */
export function PhotoFrame({ name, number, photo, team, size = "md", className }: PhotoFrameProps) {
  const s = sizes[size]

  return (
    <div className={cn("relative aspect-[4/5] shrink-0", s.frame, className)}>
      <div className="cut-corner pitch-stripes absolute inset-0 overflow-hidden">
        {number !== undefined && (
          <span
            aria-hidden
            className={cn(
              "font-display absolute -top-2 right-1 leading-none font-black text-white/15 tabular-nums",
              s.number,
            )}
          >
            {number}
          </span>
        )}
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt={name} className="absolute inset-0 size-full object-cover object-top" />
        ) : (
          <Silhouette />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-brand" />
        <div className="absolute inset-x-0 bottom-1.5 h-1 bg-pop-ink" />
      </div>
      {team && (
        <Crest
          initials={team.short}
          primary={team.primary}
          secondary={team.secondary}
          title={team.name}
          className={cn("absolute", s.crest)}
        />
      )}
    </div>
  )
}
