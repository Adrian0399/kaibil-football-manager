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
  // Mes visible (YYYY-MM); empieza en el de hoy y cambia al navegar
  const [month, setMonth] = useState<string | null>(null)
  const visible = month ?? today?.slice(0, 7) ?? null
  const range = (() => {
    if (!visible) return null
    const [y, m] = visible.split("-").map(Number) as [number, number]
    const last = new Date(y, m, 0).getDate()
    return `from=${visible}-01&to=${visible}-${String(last).padStart(2, "0")}`
  })()
  const scope = filter === "mios" ? "&mine=true" : filter === "todas" ? "" : `&leagueId=${filter}`
  const q = useApi<MatchListItem[]>(["matches", "range", range, filter], range ? `/matches?${range}${scope}` : null, { keepPrevious: true })
  const options = [...(mine ? [{ id: "mios", label: "Mis partidos" }] : []), { id: "todas", label: "Todas las ligas" }, ...(leagues.data ?? []).map((l) => ({ id: l.id, label: l.name }))]

  return (
    <>
      <ScreenHeader title="Calendario" description="Elige un día para ver sus partidos." />
      <div className="space-y-4">
        <Chips options={options} value={filter} onChange={setFilter} label="Filtrar partidos" />
        <Query q={q}>
          {(matches) => (
            <MatchCalendar
              initialDate={today}
              loading={q.isFetching}
              onMonthChange={(y, m) => setMonth(`${y}-${String(m + 1).padStart(2, "0")}`)}
              matches={matches
                .filter((m) => m.date)
                .map((m) => ({ id: m.id, date: m.date!, time: m.time ?? "", field: `${m.field ?? ""}, ${m.league}`, home: toTeam(m.home), away: toTeam(m.away), score: isClosed(m.status) || m.status === "en_vivo" ? `${m.homeGoals}-${m.awayGoals}` : undefined }))}
              getHref={(m) => (m.id ? `/partidos/${m.id}` : undefined)}
            />
          )}
        </Query>
      </div>
    </>
  )
}
