"use client"

import { useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** Selector de jornada para ver la tabla o los partidos de una jornada específica. */
export function RoundSelector({
  total,
  current,
  played,
  onChange,
}: {
  total: number
  current: number
  /** Última jornada con resultados */
  played: number
  onChange?: (round: number) => void
}) {
  const [value, setValue] = useState(current)
  const go = (r: number) => {
    const next = Math.min(total, Math.max(1, r))
    setValue(next)
    onChange?.(next)
  }

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Jornada anterior" disabled={value === 1} onClick={() => go(value - 1)}>
        <ChevronLeftIcon />
      </Button>
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1">
        {Array.from({ length: total }, (_, i) => i + 1).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => go(r)}
            aria-current={r === value ? "true" : undefined}
            className={cn(
              "font-display flex h-9 min-w-9 shrink-0 items-center justify-center rounded-md px-2 text-lg font-bold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              r === value
                ? "bg-brand text-brand-contrast"
                : r <= played
                  ? "bg-muted hover:bg-muted/70"
                  : "text-muted-foreground hover:bg-muted/50",
            )}
            title={r <= played ? `Jornada ${r}` : `Jornada ${r} (por jugar)`}
          >
            {r}
          </button>
        ))}
      </div>
      <Button variant="outline" size="icon" aria-label="Jornada siguiente" disabled={value === total} onClick={() => go(value + 1)}>
        <ChevronRightIcon />
      </Button>
    </div>
  )
}
