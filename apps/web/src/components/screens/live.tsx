"use client"

import Link from "next/link"
import { RadioIcon } from "lucide-react"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { isClosed, isLive, toTeam, uiStatus, useApi, useInstance } from "@/lib/api/hooks"
import type { MatchListItem } from "@/lib/api/types"
import { clockLabel, Empty, MatchList, Section, useNow, useToday } from "./common"
import { Query, ScreenHeader } from "./shell"

export function LiveScreen() {
  const now = useNow(1000)
  const today = useToday()
  const { data: inst } = useInstance()
  // Mientras no hay tiempo real (Socket.IO), se consulta cada 10 segundos
  const q = useApi<MatchListItem[]>(["matches", "day", today], today ? `/matches?date=${today}` : null, { refetchInterval: 10_000 })
  if (inst?.setupDone && !inst.modules.envivo) return <EmptyState icon={RadioIcon} title="Partido en vivo no está activo" description="Esta liga publica los resultados al terminar cada partido." />
  return (
    <>
      <ScreenHeader title="En vivo" description="El marcador se actualiza solo." />
      <Query q={q}>
        {(day) => {
          const live = day.filter((m) => isLive(m.status))
          const next = day.filter((m) => m.status === "programado" || m.status === "reprogramado")
          const done = day.filter((m) => isClosed(m.status) || m.status === "finalizado")
          return (
            <div className="space-y-8">
              {live.length === 0 ? (
                <EmptyState icon={RadioIcon} title="No hay partidos en juego" description={next.length ? `El siguiente empieza a las ${next[0]!.time}.` : "Hoy ya no hay más partidos."} />
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  {live.map((m) => {
                    const { clock, period } = clockLabel(m.period, m.periodStartedAt, 25, now)
                    return (
                      <Link key={m.id} href={`/partidos/${m.id}`} className="block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                        <Scoreboard home={toTeam(m.home)} away={toTeam(m.away)} homeGoals={m.homeGoals} awayGoals={m.awayGoals} status={uiStatus(m.status)} clock={clock} period={period} league={`${m.league}, jornada ${m.round}`} field={m.field ?? ""} />
                      </Link>
                    )
                  })}
                </div>
              )}
              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Más tarde">
                  <MatchList matches={next} empty={<Empty>No quedan partidos por empezar hoy.</Empty>} />
                </Section>
                <Section title="Terminados hoy">
                  <MatchList matches={done} empty={<Empty>Ninguno todavía.</Empty>} />
                </Section>
              </div>
            </div>
          )
        }}
      </Query>
    </>
  )
}
