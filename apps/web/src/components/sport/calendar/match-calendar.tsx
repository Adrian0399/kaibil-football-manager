"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, MapPinIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { CalendarMatch } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"

const weekDays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
const monthNames = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
]

const pad = (n: number) => String(n).padStart(2, "0")
const toKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

type Props = {
  matches: CalendarMatch[]
  /** Fecha inicial seleccionada, formato YYYY-MM-DD */
  initialDate: string
  /** Enlace de cada partido de la lista */
  getHref?: (m: CalendarMatch) => string | undefined
  /** Avisa el mes visible (0 = enero) para cargar sus partidos */
  onMonthChange?: (year: number, month: number) => void
  /** Cargando los partidos del mes visible */
  loading?: boolean
}

/** Calendario mensual con días de partido y la lista de partidos del día elegido. */
export function MatchCalendar({ matches, initialDate, getHref, onMonthChange, loading }: Props) {
  const [iy, im, id] = initialDate.split("-").map(Number) as [number, number, number]
  const [view, setView] = useState({ year: iy, month: im - 1 })
  const [selected, setSelected] = useState(initialDate)

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarMatch[]>()
    for (const m of matches) map.set(m.date, [...(map.get(m.date) ?? []), m])
    return map
  }, [matches])

  const cells = useMemo(() => {
    const first = new Date(view.year, view.month, 1)
    const offset = (first.getDay() + 6) % 7 // semana inicia en lunes
    const days = new Date(view.year, view.month + 1, 0).getDate()
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: days }, (_, i) => i + 1),
    ]
  }, [view])

  const move = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
    onMonthChange?.(d.getFullYear(), d.getMonth())
  }

  const dayMatches = byDate.get(selected) ?? []
  const [sy, sm, sd] = selected.split("-").map(Number) as [number, number, number]
  const selectedLabel = new Date(sy, sm - 1, sd).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  })

  return (
    <div className="grid gap-6 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6 lg:grid-cols-[1fr_1fr]">
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-3xl font-extrabold">
            {monthNames[view.month]} <span className="text-muted-foreground">{view.year}</span>
          </h3>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => move(-1)}>
              <ChevronLeftIcon />
            </Button>
            <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => move(1)}>
              <ChevronRightIcon />
            </Button>
          </div>
        </div>

        <div className={cn("grid grid-cols-7 gap-1 text-center transition-opacity", loading && "opacity-60")} aria-busy={loading || undefined}>
          {weekDays.map((d) => (
            <span key={d} className="pb-1 text-xs text-muted-foreground">
              {d}
            </span>
          ))}
          {cells.map((day, i) => {
            if (day === null) return <span key={`e${i}`} />
            const key = toKey(view.year, view.month, day)
            const count = byDate.get(key)?.length ?? 0
            const isSelected = key === selected
            const isToday = key === toKey(iy, im - 1, id)
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-pressed={isSelected}
                aria-label={`${day}${count ? `, ${count} partidos` : ""}`}
                className={cn(
                  "relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                  count > 0 && "font-display text-lg font-bold",
                  isToday && !isSelected && "ring-1 ring-brand",
                  isSelected && "bg-brand text-brand-contrast hover:bg-brand",
                )}
              >
                {day}
                {count > 0 && (
                  <span className="absolute bottom-1.5 flex gap-0.5">
                    {Array.from({ length: Math.min(count, 4) }, (_, j) => (
                      <span key={j} className={cn("size-1 rounded-full", isSelected ? "bg-brand-contrast" : "bg-brand")} />
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="min-w-0">
        <h4 className="font-display mb-3 text-2xl font-bold first-letter:uppercase">{selectedLabel}</h4>
        {dayMatches.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
            No hay partidos este día.
          </div>
        ) : (
          <ul className="space-y-2">
            {dayMatches.map((m, i) => {
              const href = getHref?.(m)
              const body = (
              <>
                <div className="w-14 shrink-0 text-center">
                  <span className="font-display block text-xl leading-none font-black tabular-nums">{m.time}</span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  {[m.home, m.away].map((t, k) => (
                    <div key={t.id} className="flex items-center gap-2">
                      <Crest initials={t.short} primary={t.primary} secondary={t.secondary} className="size-6" />
                      <span className="flex-1 truncate text-sm font-medium">{t.name}</span>
                      {m.score && (
                        <span className="font-display text-lg leading-none font-bold tabular-nums">
                          {m.score.split("-")[k]}
                        </span>
                      )}
                    </div>
                  ))}
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPinIcon className="size-3" /> {m.field}
                  </p>
                </div>
              </>
              )
              return (
                <li key={m.id ?? i}>
                  {href ? (
                    <Link href={href} className="flex items-center gap-3 rounded-xl border p-3 hover:bg-muted/50">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border p-3">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
