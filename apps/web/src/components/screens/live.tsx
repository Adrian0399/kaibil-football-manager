"use client"

import Link from "next/link"
import { RadioIcon } from "lucide-react"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { clockLabel, FINISHED, leagueOf } from "@/lib/proto/selectors"
import { useNow, useProto, useToday } from "@/lib/proto/store"
import { MatchList, Section } from "./common"
import { ScreenHeader } from "./shell"

export function LiveScreen() {
  const { state } = useProto()
  const now = useNow(1000)
  const today = useToday()
  const live = state.matches.filter((m) => m.status === "en-vivo" || m.status === "medio-tiempo")
  const todays = state.matches.filter((m) => m.date === today).sort((a, b) => a.time.localeCompare(b.time) || a.field.localeCompare(b.field))
  const next = todays.filter((m) => m.status === "programado" || m.status === "reprogramado")
  const done = todays.filter((m) => FINISHED.has(m.status))
  if (!state.config.modules.envivo) {
    return <EmptyState icon={RadioIcon} title="Partido en vivo no está activo" description="Esta liga publica los resultados al terminar cada partido. Consulta el calendario." />
  }

  return (
    <>
      <ScreenHeader title="En vivo" description="El marcador se actualiza solo. Abre el registro del árbitro en otra pestaña para verlo moverse." />
      <div className="space-y-8">
        {live.length === 0 ? (
          <EmptyState icon={RadioIcon} title="No hay partidos en juego" description={next.length ? `El siguiente empieza a las ${next[0]!.time}.` : "Hoy ya no hay más partidos."} />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {live.map((m) => {
              const league = leagueOf(state, m.leagueId)!
              const { clock, period } = clockLabel(m, league, now)
              return (
                <Link key={m.id} href={`/partidos/${m.id}`} className="block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  <Scoreboard
                    home={state.teams[m.homeId]!}
                    away={state.teams[m.awayId]!}
                    homeGoals={m.homeGoals}
                    awayGoals={m.awayGoals}
                    status={m.status}
                    clock={clock}
                    period={period}
                    league={`${league.name}, jornada ${m.round}`}
                    field={m.field}
                  />
                </Link>
              )
            })}
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-2">
          <Section title="Más tarde">
            <MatchList matches={next} empty={<p className="text-sm text-muted-foreground">No quedan partidos por empezar hoy.</p>} />
          </Section>
          <Section title="Terminados hoy">
            <MatchList matches={done} empty={<p className="text-sm text-muted-foreground">Ninguno todavía.</p>} />
          </Section>
        </div>
      </div>
    </>
  )
}
