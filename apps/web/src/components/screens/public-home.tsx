"use client"

import Link from "next/link"
import { LogInIcon, MapPinIcon, RadioIcon, TrophyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { clockLabel, FINISHED, formatDate, leagueOf, standings } from "@/lib/proto/selectors"
import { useNow, useProto, useToday } from "@/lib/proto/store"
import { MatchList, Section } from "./common"

/** Portada pública de la instancia: sin cuenta se ven ligas, en vivo, resultados y próximos partidos. */
export function PublicHomeScreen() {
  const { state } = useProto()
  const now = useNow(1000)
  const today = useToday()
  if (!today) return null
  const live = state.matches.filter((m) => m.status === "en-vivo" || m.status === "medio-tiempo")
  const results = state.matches
    .filter((m) => FINISHED.has(m.status) && m.date <= today)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    .slice(0, 6)
  const upcoming = state.matches
    .filter((m) => !FINISHED.has(m.status) && m.status !== "en-vivo" && m.status !== "medio-tiempo" && m.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, 6)
  const logged = state.role !== "publico"

  return (
    <div className="space-y-10">
      <section className="pitch-stripes relative overflow-hidden rounded-3xl px-6 py-10 text-white sm:px-10 sm:py-14">
        <p className="text-sm text-white/75">{state.config.city}</p>
        <h1 className="font-display mt-1 text-6xl leading-[0.85] font-black sm:text-7xl">{state.config.name}</h1>
        <p className="mt-3 max-w-xl text-white/85">
          {state.leagues.length} {state.leagues.length === 1 ? "liga" : "ligas"} en {state.venues.length} {state.venues.length === 1 ? "sede" : "sedes"}. Tablas, resultados y partidos en vivo.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {state.config.modules.envivo && live.length > 0 && (
            <Button size="lg" className="bg-white text-brand-deep hover:bg-white/90" render={<Link href="/en-vivo" />} nativeButton={false}>
              <RadioIcon /> {live.length} en vivo ahora
            </Button>
          )}
          <Button size="lg" variant="outline" className="border-white/60 bg-transparent text-white hover:bg-white/10" render={<Link href={logged ? "/inicio" : "/login"} />} nativeButton={false}>
            <LogInIcon /> {logged ? "Ir a mi panel" : "Entrar"}
          </Button>
        </div>
      </section>

      {state.config.modules.envivo && live.length > 0 && (
        <Section title="En vivo" action={<Link href="/en-vivo" className="text-sm font-medium text-brand hover:underline">Ver todos</Link>}>
          <div className="grid gap-4 lg:grid-cols-2">
            {live.slice(0, 2).map((m) => {
              const league = leagueOf(state, m.leagueId)!
              const { clock, period } = clockLabel(m, league, now)
              return (
                <Link key={m.id} href={`/partidos/${m.id}`} className="block">
                  <Scoreboard home={state.teams[m.homeId]!} away={state.teams[m.awayId]!} homeGoals={m.homeGoals} awayGoals={m.awayGoals} status={m.status} clock={clock} period={period} league={league.name} field={m.field} />
                </Link>
              )
            })}
          </div>
        </Section>
      )}

      <Section title="Ligas">
        <div className="grid gap-4 md:grid-cols-2">
          {state.leagues.map((l) => {
            const rows = standings(state, l.id).slice(0, 3)
            return (
              <Link key={l.id} href={`/ligas/${l.id}`} className="space-y-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 hover:ring-brand">
                <div className="flex items-center gap-2">
                  <ModalityBadge modality={l.modality} />
                  <span className="font-display text-2xl font-extrabold">{l.name}</span>
                </div>
                {l.champion ? (
                  <p className="flex items-center gap-2 text-sm">
                    <TrophyIcon className="size-4 text-pop-ink" /> Campeón: <TeamBadge team={state.teams[l.champion.first]!} size="sm" />
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {rows.map((r, i) => (
                      <li key={r.teamId} className="flex items-center gap-2 text-sm">
                        <span className="font-display w-5 text-lg font-black text-muted-foreground">{i + 1}</span>
                        <span className="flex-1">
                          <TeamBadge team={state.teams[r.teamId]!} size="sm" />
                        </span>
                        <span className="font-display text-lg font-bold tabular-nums">{r.pts}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPinIcon className="size-3" /> {state.venues.find((v) => v.id === l.venueId)?.name}
                </p>
              </Link>
            )
          })}
        </div>
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Próximos partidos" action={<Link href="/calendario" className="text-sm font-medium text-brand hover:underline">Calendario</Link>}>
          <MatchList matches={upcoming} empty={<p className="text-sm text-muted-foreground">Sin partidos programados.</p>} />
          {upcoming[0] && <p className="text-xs text-muted-foreground">El siguiente: {formatDate(upcoming[0].date)}.</p>}
        </Section>
        <Section title="Resultados recientes">
          <MatchList matches={results} empty={<p className="text-sm text-muted-foreground">Aún no hay resultados.</p>} />
        </Section>
      </div>
    </div>
  )
}
