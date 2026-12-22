"use client"

import Link from "next/link"
import { LogInIcon, RadioIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { isClosed, isLive, toTeam, uiStatus, useApi, useInstance, useSession } from "@/lib/api/hooks"
import type { League, MatchListItem, Standings } from "@/lib/api/types"
import { clockLabel, Empty, MatchList, Section, useNow, useToday } from "./common"

type Champion = { seasonId: string; season: string; champion: string; short: string; primaryColor: string; secondaryColor: string }
const seasonState: Partial<Record<string, string>> = { inscripciones: "Inscripciones abiertas", calendario_borrador: "Calendario en preparación", borrador: "Temporada en preparación" }

function LeagueTop({ league }: { league: League }) {
  const s = league.currentSeason
  const t = useApi<Standings>(["standings", s?.id], s ? `/seasons/${s.id}/standings` : null)
  // Sin tabla en curso (temporada terminada o por empezar): el último campeón
  const noTable = !!t.data && !t.data.rows.some((r) => r.pj > 0)
  const champs = useApi<Champion[]>(["champions", league.id], !s || noTable ? `/leagues/${league.id}/champions` : null)
  const last = champs.data?.at(0)
  return (
    <Link href={`/ligas/${league.id}`} className="space-y-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 hover:ring-brand">
      <div className="flex items-center gap-2">
        <ModalityBadge modality={league.modality} />
        <span className="font-display text-2xl font-extrabold">{league.name}</span>
      </div>
      {(!s || noTable) && (
        <div className="space-y-1 text-sm">
          {s && seasonState[s.status] && (
            <p className="font-medium">
              {seasonState[s.status]} · {s.name}
            </p>
          )}
          {last ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden>🏆</span> Campeón {last.season}: <TeamBadge team={{ id: last.seasonId, name: last.champion, short: last.short, primary: last.primaryColor, secondary: last.secondaryColor }} size="sm" />
            </p>
          ) : (
            !s && <p className="text-muted-foreground">Sin temporada activa.</p>
          )}
        </div>
      )}
      <ol className="space-y-1.5">
        {(noTable ? [] : (t.data?.rows ?? [])).slice(0, 3).map((r) => (
          <li key={r.teamId} className="flex items-center gap-2 text-sm">
            <span className="font-display w-5 text-lg font-black text-muted-foreground">{r.position}</span>
            <span className="flex-1">
              <TeamBadge team={toTeam(r.team)} size="sm" />
            </span>
            <span className="font-display text-lg font-bold tabular-nums">{r.pts}</span>
          </li>
        ))}
      </ol>
    </Link>
  )
}

/** Portada pública: ligas, en vivo, próximos partidos y resultados. */
export function PublicHomeScreen() {
  const { data: inst } = useInstance()
  const { role } = useSession()
  const now = useNow(1000)
  const today = useToday()
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  const live = useApi<MatchListItem[]>(["matches", "live"], "/matches?status=en_vivo,medio_tiempo")
  const plus = (days: number) => {
    const d = new Date(`${today}T12:00:00`)
    d.setDate(d.getDate() + days)
    return d.toISOString().slice(0, 10)
  }
  const week = useApi<MatchListItem[]>(["matches", "week", today], today ? `/matches?from=${plus(-7)}&to=${plus(7)}` : null)
  const i = inst?.setupDone ? inst : null
  const upcoming = (week.data ?? []).filter((m) => !isClosed(m.status) && !isLive(m.status) && m.date && m.date >= today).slice(0, 6)
  const results = (week.data ?? []).filter((m) => isClosed(m.status)).reverse().slice(0, 6)

  return (
    <div className="space-y-10">
      <section className="pitch-stripes relative overflow-hidden rounded-3xl px-6 py-10 text-white sm:px-10 sm:py-14">
        <p className="text-sm text-white/75">{i?.city}</p>
        <h1 className="font-display mt-1 text-6xl leading-[0.85] font-black sm:text-7xl">{i?.name ?? "KaibilFootball"}</h1>
        <p className="mt-3 max-w-xl text-white/85">Tablas, resultados y partidos en vivo.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {i?.modules.envivo && (live.data?.length ?? 0) > 0 && (
            <Button size="lg" className="bg-white text-brand-deep hover:bg-white/90" render={<Link href="/en-vivo" />} nativeButton={false}>
              <RadioIcon /> {live.data!.length} en vivo ahora
            </Button>
          )}
          <Button size="lg" variant="outline" className="border-white/60 bg-transparent text-white hover:bg-white/10" render={<Link href={role === "publico" ? "/login" : "/inicio"} />} nativeButton={false}>
            <LogInIcon /> {role === "publico" ? "Entrar" : "Ir a mi panel"}
          </Button>
        </div>
      </section>

      {i?.modules.envivo && (live.data?.length ?? 0) > 0 && (
        <Section title="En vivo" action={<Link href="/en-vivo" className="text-sm font-medium text-brand hover:underline">Ver todos</Link>}>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {live.data!.slice(0, 2).map((m) => {
              const { clock, period } = clockLabel(m.period, m.periodStartedAt, 25, now)
              return (
                <Link key={m.id} href={`/partidos/${m.id}`} className="block">
                  <Scoreboard home={toTeam(m.home)} away={toTeam(m.away)} homeGoals={m.homeGoals} awayGoals={m.awayGoals} status={uiStatus(m.status)} clock={clock} period={period} league={m.league} field={m.field ?? ""} />
                </Link>
              )
            })}
          </div>
        </Section>
      )}

      <Section title="Ligas">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(leagues.data ?? []).map((l) => (
            <LeagueTop key={l.id} league={l} />
          ))}
        </div>
      </Section>

      {/* grid-cols-1: sin él, la columna crece al ancho de las filas y la página se desborda en celular */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Section title="Próximos partidos" action={<Link href="/calendario" className="text-sm font-medium text-brand hover:underline">Calendario</Link>}>
          <MatchList matches={upcoming} empty={<Empty>Sin partidos esta semana.</Empty>} />
        </Section>
        <Section title="Resultados recientes">
          <MatchList matches={results} empty={<Empty>Aún no hay resultados esta semana.</Empty>} />
        </Section>
      </div>
    </div>
  )
}
