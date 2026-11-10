"use client"

import { useState } from "react"
import { CheckIcon, QrCodeIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { RosterPlayer } from "@/components/demo/data"
import { PlayerStatusBadge } from "@/components/sport/players/player-status"

/** Pase de lista antes del partido. Los suspendidos aparecen bloqueados. */
export function CheckInList({
  players,
  minPlayers,
  value,
  onChange,
  title = "Pase de lista",
}: {
  players: RosterPlayer[]
  minPlayers: number
  /** Modo controlado: ids presentes */
  value?: string[]
  onChange?: (ids: string[]) => void
  title?: string
}) {
  const [internal, setInternal] = useState<string[]>([])
  const present = value ?? internal
  const toggle = (id: string) => {
    const next = present.includes(id) ? present.filter((x) => x !== id) : [...present, id]
    if (onChange) onChange(next)
    else setInternal(next)
  }
  const ready = present.length >= minPlayers

  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <header className="flex items-center justify-between gap-3 border-b p-4">
        <div>
          <h3 className="font-display text-2xl leading-none font-extrabold">{title}</h3>
          <p className={cn("text-sm", ready ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
            {present.length} presentes, mínimo {minPlayers} para iniciar
          </p>
        </div>
        <Button variant="outline" size="sm">
          <QrCodeIcon /> Escanear credencial
        </Button>
      </header>
      <ul className="divide-y">
        {players.map((p) => {
          const blocked = p.status === "suspendido" || p.status === "pendiente"
          const on = present.includes(p.id)
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={blocked}
                onClick={() => toggle(p.id)}
                aria-pressed={on}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none focus-visible:bg-muted disabled:cursor-not-allowed",
                  on && "bg-brand-soft",
                  blocked && "opacity-60",
                )}
              >
                <span className="font-display w-7 text-right text-xl font-black text-muted-foreground tabular-nums">{p.number}</span>
                <span className="flex-1">
                  <span className="block font-medium">{p.name}</span>
                  {blocked && <PlayerStatusBadge status={p.status} />}
                </span>
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border-2",
                    on ? "border-brand bg-brand text-brand-contrast" : "border-muted-foreground/40",
                  )}
                >
                  {on && <CheckIcon className="size-4" />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
