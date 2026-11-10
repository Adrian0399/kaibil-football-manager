"use client"

import { useState } from "react"
import { MinusIcon, PlusIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { CardIcon } from "@/components/sport/matches/card-icon"

type Roster = { number: number; name: string }[]
type Side = "home" | "away"

function GoalCounter({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon-lg" aria-label={`Quitar gol a ${label}`} onClick={() => onChange(Math.max(0, value - 1))}>
        <MinusIcon />
      </Button>
      <span className="font-display w-14 text-center text-6xl leading-none font-black tabular-nums">{value}</span>
      <Button size="icon-lg" aria-label={`Sumar gol a ${label}`} onClick={() => onChange(value + 1)}>
        <PlusIcon />
      </Button>
    </div>
  )
}

/**
 * Captura rápida al final del partido: marcador, goleadores y tarjetas en una sola pantalla.
 * Para cuando el árbitro no pudo registrar en vivo.
 */
export type QuickResult = {
  goals: { home: number; away: number }
  scorers: Record<Side, number[]>
  cards: { side: Side; number: number; color: "amarilla" | "roja" }[]
  notes: string
}

export function QuickResultForm({
  home,
  away,
  homeRoster,
  awayRoster,
  onSave,
}: {
  home: Team
  away: Team
  homeRoster: Roster
  awayRoster: Roster
  onSave?: (r: QuickResult) => void
}) {
  const [notes, setNotes] = useState("")
  const [goals, setGoals] = useState({ home: 0, away: 0 })
  const [scorers, setScorers] = useState<Record<Side, number[]>>({ home: [], away: [] })
  const [cards, setCards] = useState<{ side: Side; number: number; color: "amarilla" | "roja" }[]>([])
  const [cardMode, setCardMode] = useState<"amarilla" | "roja" | null>(null)

  const sides = [
    { side: "home" as const, team: home, roster: homeRoster },
    { side: "away" as const, team: away, roster: awayRoster },
  ]

  function tapPlayer(side: Side, number: number) {
    if (cardMode) {
      setCards((c) => [...c, { side, number, color: cardMode }])
      setCardMode(null)
      return
    }
    if (scorers[side].length >= goals[side]) {
      toast.warning(`Primero suma el gol en el marcador de ${side === "home" ? home.name : away.name}.`)
      return
    }
    setScorers((s) => ({ ...s, [side]: [...s[side], number] }))
  }

  const missing = goals.home - scorers.home.length + (goals.away - scorers.away.length)

  return (
    <section className="space-y-5 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
      <div className="grid gap-6 sm:grid-cols-2">
        {sides.map(({ side, team, roster }) => (
          <div key={side} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Crest initials={team.short} primary={team.primary} secondary={team.secondary} className="size-9" />
                <span className="font-display text-2xl leading-none font-extrabold">{team.name}</span>
              </span>
            </div>
            <GoalCounter value={goals[side]} label={team.name} onChange={(n) => {
              setGoals((g) => ({ ...g, [side]: n }))
              setScorers((s) => ({ ...s, [side]: s[side].slice(0, n) }))
            }} />
            <div>
              <p className="mb-1.5 text-xs text-muted-foreground">
                {cardMode ? `Toca al jugador con tarjeta ${cardMode}` : "Toca al jugador que anotó"}
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {roster.map((p) => {
                  const g = scorers[side].filter((n) => n === p.number).length
                  return (
                    <button
                      key={p.number}
                      type="button"
                      onClick={() => tapPlayer(side, p.number)}
                      title={p.name}
                      className="font-display relative h-12 rounded-lg bg-muted text-xl font-bold tabular-nums outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {p.number}
                      {g > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-brand font-sans text-[11px] text-brand-contrast">
                          {g}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <span className="text-sm text-muted-foreground">Tarjetas:</span>
        <Button variant={cardMode === "amarilla" ? "default" : "outline"} size="sm" onClick={() => setCardMode(cardMode === "amarilla" ? null : "amarilla")}>
          <CardIcon color="amarilla" /> Amarilla
        </Button>
        <Button variant={cardMode === "roja" ? "default" : "outline"} size="sm" onClick={() => setCardMode(cardMode === "roja" ? null : "roja")}>
          <CardIcon color="roja" /> Roja
        </Button>
        {cards.map((c, i) => (
          <span key={i} className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2 text-xs">
            <CardIcon color={c.color} /> #{c.number} {c.side === "home" ? home.short : away.short}
            <button type="button" aria-label="Quitar tarjeta" onClick={() => setCards((cs) => cs.filter((_, j) => j !== i))} className="rounded-full p-0.5 hover:bg-background">
              <XIcon className="size-3" />
            </button>
          </span>
        ))}
      </div>

      <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observaciones (opcional): incidencias, lesiones, retrasos…" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {missing > 0 ? `Faltan ${missing} goleadores por asignar.` : "Goleadores completos."}
        </p>
        <Button
          size="lg"
          onClick={() =>
            onSave
              ? onSave({ goals, scorers, cards, notes })
              : toast.success(`Resultado guardado: ${home.short} ${goals.home}-${goals.away} ${away.short}`)
          }
        >
          Guardar resultado
        </Button>
      </div>
    </section>
  )
}
