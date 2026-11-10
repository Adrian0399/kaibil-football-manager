"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { MatchCalendar } from "@/components/sport/calendar/match-calendar"
import { me, teamsOfPlayer } from "@/lib/proto/selectors"
import { useProto, useToday } from "@/lib/proto/store"
import type { MatchRec, ProtoView } from "@/lib/proto/types"
import { ScreenHeader } from "./shell"

/** Partidos que le tocan a la persona del rol actual (vacío para admin: ve todo). */
function mineFilter(state: ProtoView): ((m: MatchRec) => boolean) | null {
  const user = me(state)
  if (!user) return null
  if (state.role === "arbitro") return (m) => m.refereeId === user.id
  if (state.role === "dt") return (m) => user.teamIds.includes(m.homeId) || user.teamIds.includes(m.awayId)
  if (state.role === "jugador" && user.playerId) {
    const ids = teamsOfPlayer(state, user.playerId).map((t) => t.id)
    return (m) => ids.includes(m.homeId) || ids.includes(m.awayId)
  }
  return null
}

export function CalendarScreen() {
  const { state } = useProto()
  const today = useToday()
  const mine = mineFilter(state)
  const [filter, setFilter] = useState<string>(mine ? "mios" : "todas")
  if (!today) return null

  const options = [...(mine ? [{ id: "mios", label: "Mis partidos" }] : []), { id: "todas", label: "Todas las ligas" }, ...state.leagues.map((l) => ({ id: l.id, label: l.name }))]
  const matches = state.matches.filter((m) => (filter === "mios" ? mine!(m) : filter === "todas" ? true : m.leagueId === filter))
  const started = (m: MatchRec) => m.status !== "programado" && m.status !== "reprogramado"

  return (
    <>
      <ScreenHeader title="Calendario" description="Elige un día para ver sus partidos." />
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Filtrar partidos" className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={filter === o.id}
              onClick={() => setFilter(o.id)}
              className={cn("rounded-full px-3 py-1 text-sm", filter === o.id ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}
            >
              {o.label}
            </button>
          ))}
        </div>
        <MatchCalendar
          initialDate={today}
          matches={matches.map((m) => ({
            id: m.id,
            date: m.date,
            time: m.time,
            field: `${m.field}, ${state.leagues.find((l) => l.id === m.leagueId)?.name ?? ""}`,
            home: state.teams[m.homeId]!,
            away: state.teams[m.awayId]!,
            score: started(m) ? `${m.homeGoals}-${m.awayGoals}` : undefined,
          }))}
          getHref={(m) => (m.id ? `/partidos/${m.id}` : undefined)}
        />
      </div>
    </>
  )
}
