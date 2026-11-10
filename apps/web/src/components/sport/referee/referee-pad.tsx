"use client"

import { useRef, useState } from "react"
import { RepeatIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type EventType = "gol" | "amarilla" | "roja" | "cambio"
type Side = "local" | "visita"
type MatchEvent = { id: number; type: EventType; side: Side; player: number }

const players: Record<Side, number[]> = {
  local: [1, 4, 5, 7, 9, 10, 11],
  visita: [1, 2, 3, 6, 8, 14, 19],
}

const eventLabel: Record<EventType, string> = {
  gol: "⚽ Gol",
  amarilla: "Amarilla",
  roja: "Roja",
  cambio: "Cambio",
}

/** Prototipo de la app del árbitro: registrar un evento en 2 toques. */
export function RefereePad() {
  const [events, setEvents] = useState<MatchEvent[]>([])
  const [pending, setPending] = useState<{ type: EventType; side: Side } | null>(null)
  const nextId = useRef(1)

  const goals = (side: Side) => events.filter((e) => e.type === "gol" && e.side === side).length

  function register(player: number) {
    if (!pending) return
    const ev: MatchEvent = { id: nextId.current++, ...pending, player }
    setEvents((prev) => [ev, ...prev])
    setPending(null)
    toast.success(`${eventLabel[ev.type]} · #${player} (${ev.side})`)
  }

  function undo() {
    const [last, ...rest] = events
    if (!last) return
    setEvents(rest)
    toast.info(`Deshecho: ${eventLabel[last.type]} #${last.player}`)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Tigres vs Leones</span>
          <span className="text-3xl font-bold tabular-nums">
            {goals("local")} – {goals("visita")}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!pending ? (
          <div className="grid grid-cols-2 gap-3">
            {(["local", "visita"] as Side[]).map((side) => (
              <div key={side} className="space-y-2">
                <p className="text-center text-sm font-medium text-muted-foreground">
                  {side === "local" ? "Tigres" : "Leones"}
                </p>
                <Button className="h-14 w-full text-base" onClick={() => setPending({ type: "gol", side })}>
                  ⚽ Gol
                </Button>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    className="h-12"
                    aria-label="Tarjeta amarilla"
                    onClick={() => setPending({ type: "amarilla", side })}
                  >
                    <span className="h-5 w-3.5 rounded-sm bg-yellow-400" />
                  </Button>
                  <Button
                    variant="outline"
                    className="h-12"
                    aria-label="Tarjeta roja"
                    onClick={() => setPending({ type: "roja", side })}
                  >
                    <span className="h-5 w-3.5 rounded-sm bg-red-600" />
                  </Button>
                  <Button
                    variant="outline"
                    className="h-12"
                    aria-label="Cambio"
                    onClick={() => setPending({ type: "cambio", side })}
                  >
                    <RepeatIcon />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-center text-sm">
              <strong>{eventLabel[pending.type]}</strong> — elige jugador
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {players[pending.side].map((n) => (
                <Button
                  key={n}
                  variant="secondary"
                  className="h-14 text-lg font-bold tabular-nums"
                  onClick={() => register(n)}
                >
                  {n}
                </Button>
              ))}
            </div>
            <Button variant="ghost" className="w-full" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">{events.length} eventos</span>
          <Button variant="outline" size="sm" onClick={undo} disabled={!events.length}>
            <Undo2Icon /> Deshacer
          </Button>
        </div>

        {events.length > 0 && (
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {events.map((e) => (
              <li
                key={e.id}
                className={cn(
                  "flex justify-between rounded px-2 py-1",
                  e.side === "local" ? "bg-muted" : "bg-muted/50",
                )}
              >
                <span>{eventLabel[e.type]}</span>
                <span className="text-muted-foreground">
                  #{e.player} · {e.side === "local" ? "Tigres" : "Leones"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
