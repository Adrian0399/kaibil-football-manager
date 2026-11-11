"use client"

import { useState } from "react"
import { MatchCalendar } from "@/components/sport/calendar/match-calendar"
import { isClosed, toTeam, useApi, useSession } from "@/lib/api/hooks"
import type { League, MatchListItem } from "@/lib/api/types"
import { Chips, useToday } from "./common"
import { Query, ScreenHeader } from "./shell"

export function CalendarScreen() {
  const { role } = useSession()
  const today = useToday()
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  const mine = role !== "publico" && role !== "admin"
  const [filter, setFilter] = useState<string>(mine ? "mios" : "todas")
  // Tres meses alrededor de hoy
  const range = (() => {
    if (!today) return null
    const d = new Date(`${today}T12:00:00`)
    const from = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString().slice(0, 10)
    const to = new Date(d.getFullYear(), d.getMonth() + 2, 0).toISOString().slice(0, 10)
    return `from=${from}&to=${to}`
  })()
  const q = useApi<MatchListItem[]>(["matches", "range", range, filter], range ? `/matches?${range}${filter === "mios" ? "&mine=true" : ""}` : null)
  const options = [...(mine ? [{ id: "mios", label: "Mis partidos" }] : []), { id: "todas", label: "Todas las ligas" }, ...(leagues.data ?? []).map((l) => ({ id: l.id, label: l.name }))]

  return (
    <>
      <ScreenHeader title="Calendario" description="Elige un día para ver sus partidos." />
      <div className="space-y-4">
        <Chips options={options} value={filter} onChange={setFilter} label="Filtrar partidos" />
        <Query q={q}>
          {(matches) => (
            <MatchCalendar
              key={filter}
              initialDate={today}
              matches={matches
                .filter((m) => m.date && (filter === "mios" || filter === "todas" || m.leagueId === filter))
                .map((m) => ({ id: m.id, date: m.date!, time: m.time ?? "", field: `${m.field ?? ""}, ${m.league}`, home: toTeam(m.home), away: toTeam(m.away), score: isClosed(m.status) || m.status === "en_vivo" ? `${m.homeGoals}-${m.awayGoals}` : undefined }))}
              getHref={(m) => (m.id ? `/partidos/${m.id}` : undefined)}
            />
          )}
        </Query>
      </div>
    </>
  )
}
