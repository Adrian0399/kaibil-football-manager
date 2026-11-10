"use client"

import { useState } from "react"
import { MinusIcon, PlusIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const days = [
  { id: "L", name: "Lunes" },
  { id: "M", name: "Martes" },
  { id: "X", name: "Miércoles" },
  { id: "J", name: "Jueves" },
  { id: "V", name: "Viernes" },
  { id: "S", name: "Sábado" },
  { id: "D", name: "Domingo" },
]

/** Selector de días de la semana. */
export function WeekdayPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Días de juego">
      {days.map((d) => {
        const on = value.includes(d.id)
        return (
          <button
            key={d.id}
            type="button"
            aria-pressed={on}
            title={d.name}
            onClick={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id])}
            className={cn(
              "font-display size-10 rounded-lg text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              on ? "bg-brand text-brand-contrast" : "bg-muted text-muted-foreground hover:bg-muted/70",
            )}
          >
            {d.id}
          </button>
        )
      })}
    </div>
  )
}

function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number) as [number, number]
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

function Stepper({ label, value, set, min, max }: { label: string; value: number; set: (n: number) => void; min: number; max: number }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" aria-label={`Menos ${label.toLowerCase()}`} onClick={() => set(Math.max(min, value - 1))}>
          <MinusIcon />
        </Button>
        <span className="font-display w-10 text-center text-2xl font-black tabular-nums">{value}</span>
        <Button variant="outline" size="icon" aria-label={`Más ${label.toLowerCase()}`} onClick={() => set(Math.min(max, value + 1))}>
          <PlusIcon />
        </Button>
      </div>
    </div>
  )
}

/**
 * Configuración de horarios de una temporada: días, hora de inicio, duración del slot,
 * número de partidos por cancha y canchas. Calcula la capacidad por jornada.
 */
export function ScheduleEditor({ teams = 16 }: { teams?: number }) {
  const [selected, setSelected] = useState<string[]>(["S"])
  const [start, setStart] = useState("17:00")
  const [duration, setDuration] = useState(60)
  const [slots, setSlots] = useState(4)
  const [fields, setFields] = useState(2)

  const perRound = Math.floor(teams / 2)
  const capacity = slots * fields * selected.length
  const fits = capacity >= perRound
  const times = Array.from({ length: slots }, (_, i) => addMinutes(start, i * duration))

  return (
    <section className="space-y-5 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
      <div className="space-y-1.5">
        <Label>Días de juego</Label>
        <WeekdayPicker value={selected} onChange={setSelected} />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="start">Primer partido</Label>
          <Input id="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="dur">Duración del horario (min)</Label>
          <Input id="dur" type="number" min={30} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value) || 60)} />
        </div>
        <Stepper label="Partidos por cancha" value={slots} set={setSlots} min={1} max={8} />
        <Stepper label="Canchas" value={fields} set={setFields} min={1} max={8} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {times.map((t) => (
          <span key={t} className="font-display rounded-md bg-muted px-2 py-1 text-base font-bold tabular-nums">
            {t}
          </span>
        ))}
      </div>
      <div
        className={cn(
          "rounded-xl p-4 text-sm",
          fits ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300" : "bg-red-600/10 text-red-800 dark:text-red-300",
        )}
      >
        <p className="font-semibold">
          {fits ? "La jornada cabe en los horarios elegidos." : `Faltan ${perRound - capacity} horarios para jugar la jornada completa.`}
        </p>
        <p>
          {teams} equipos juegan {perRound} partidos por jornada. Hay {capacity} horarios disponibles por semana.
          {!fits && " Agrega una cancha, un día o más partidos por cancha."}
        </p>
      </div>
    </section>
  )
}
