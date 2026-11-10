import { cn } from "@/lib/utils"

export type LineupPlayer = { number: number; name: string }

/**
 * Formaciones por modalidad. Cada fila va de la portería hacia el ataque.
 * "1-3-2-1" en 7v7 = portero, 3 defensas, 2 medios, 1 delantero.
 */
export const formations: Record<string, number[]> = {
  "5v5 1-2-1-1": [1, 2, 1, 1],
  "6v6 1-2-2-1": [1, 2, 2, 1],
  "7v7 1-3-2-1": [1, 3, 2, 1],
  "7v7 1-2-3-1": [1, 2, 3, 1],
  "9v9 1-3-3-2": [1, 3, 3, 2],
  "11v11 1-4-4-2": [1, 4, 4, 2],
  "11v11 1-4-3-3": [1, 4, 3, 3],
}

/** Cancha vertical con la alineación colocada según la formación. */
export function LineupPitch({
  formation,
  players,
  className,
}: {
  formation: keyof typeof formations | string
  players: LineupPlayer[]
  className?: string
}) {
  const rows = formations[formation] ?? [1]
  let idx = 0
  const placed = rows.map((count, r) =>
    Array.from({ length: count }, (_, i) => {
      const p = players[idx++]
      return {
        p,
        x: ((i + 1) / (count + 1)) * 100,
        y: 92 - (r / (rows.length - 1 || 1)) * 78,
      }
    }),
  )

  return (
    <div className={cn("relative aspect-[3/4] w-full overflow-hidden rounded-2xl", className)}>
      <div className="absolute inset-0 bg-emerald-700 [background-image:repeating-linear-gradient(0deg,rgb(255_255_255/0.06)_0_10%,transparent_10%_20%)]" />
      <svg viewBox="0 0 300 400" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <g fill="none" stroke="rgb(255 255 255 / 0.55)" strokeWidth="2">
          <rect x="12" y="12" width="276" height="376" />
          <line x1="12" y1="200" x2="288" y2="200" />
          <circle cx="150" cy="200" r="40" />
          <rect x="80" y="12" width="140" height="56" />
          <rect x="80" y="332" width="140" height="56" />
          <rect x="120" y="12" width="60" height="20" />
          <rect x="120" y="368" width="60" height="20" />
        </g>
      </svg>
      {placed.flat().map(({ p, x, y }, i) =>
        p ? (
          <div
            key={i}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <span
              className={cn(
                "font-display flex size-10 items-center justify-center rounded-full text-lg font-black shadow-md ring-2 ring-white tabular-nums",
                i === 0 ? "bg-pop text-pop-contrast" : "bg-brand text-brand-contrast",
              )}
            >
              {p.number}
            </span>
            <span className="max-w-20 truncate rounded bg-black/55 px-1.5 text-[11px] font-medium text-white">{p.name}</span>
          </div>
        ) : null,
      )}
    </div>
  )
}
