import { ArrowDownIcon, ArrowUpIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TimelineEvent } from "@/components/demo/data"
import { CardIcon } from "./card-icon"

function EventIcon({ type }: { type: TimelineEvent["type"] }) {
  switch (type) {
    case "gol":
    case "penal":
      return <span aria-hidden>⚽</span>
    case "autogol":
      return <span aria-hidden className="grayscale">⚽</span>
    case "amarilla":
    case "roja":
    case "azul":
      return <CardIcon color={type} />
    case "cambio":
      return (
        <span aria-hidden className="flex flex-col leading-none">
          <ArrowUpIcon className="size-3 text-emerald-600" />
          <ArrowDownIcon className="size-3 text-red-600" />
        </span>
      )
    default:
      return null
  }
}

const labels: Record<TimelineEvent["type"], string> = {
  gol: "Gol",
  autogol: "Autogol",
  penal: "Gol de penal",
  amarilla: "Amarilla",
  roja: "Roja",
  azul: "Azul",
  cambio: "Cambio",
  "medio-tiempo": "Medio tiempo",
}

/** Línea de tiempo del partido: eventos del local a la izquierda y de la visita a la derecha. */
export function MatchTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="relative space-y-1 before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-border">
      {events.map((e, i) => {
        if (e.type === "medio-tiempo") {
          return (
            <li key={i} className="relative flex justify-center py-2">
              <span className="relative rounded-full bg-muted px-3 py-0.5 text-xs font-medium text-muted-foreground">
                Medio tiempo
              </span>
            </li>
          )
        }
        const home = e.side === "local"
        const isGoal = e.type === "gol" || e.type === "penal" || e.type === "autogol"
        return (
          <li key={i} className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1.5">
            <div className={cn("flex items-center gap-2", home ? "col-start-1 justify-end text-right" : "col-start-3")}>
              {!home && <EventIcon type={e.type} />}
              <div className="min-w-0">
                <p className={cn("truncate text-sm", isGoal ? "font-semibold" : "")}>
                  {e.player}
                  {e.type === "penal" && <span className="font-normal text-muted-foreground"> (penal)</span>}
                </p>
                {e.related && (
                  <p className="truncate text-xs text-muted-foreground">
                    {e.type === "cambio" ? `Sale ${e.related}` : `Asistencia: ${e.related}`}
                  </p>
                )}
                <span className="sr-only">{labels[e.type]}</span>
              </div>
              {home && <EventIcon type={e.type} />}
            </div>
            <span
              className={cn(
                "font-display relative col-start-2 row-start-1 flex size-9 items-center justify-center rounded-full text-sm font-bold tabular-nums ring-4 ring-card",
                isGoal ? "bg-brand text-brand-contrast" : "bg-muted text-foreground",
              )}
            >
              {e.minute !== null ? <>{e.minute}&apos;</> : <span aria-label="Sin minuto">–</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
