"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { CrownIcon, DicesIcon, ListChecksIcon, PlusIcon, SendIcon, SwordsIcon, Trash2Icon, TrophyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ChampionBanner, LeagueHeroBanner } from "@/components/sport/banners/banners"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { Bracket } from "@/components/sport/competition/bracket"
import { RoundSelector } from "@/components/sport/competition/round-selector"
import { StandingsTable } from "@/components/sport/competition/standings-table"
import { TopScorers } from "@/components/sport/competition/top-scorers"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { TeamCard } from "@/components/sport/teams/team-card"
import { api } from "@/lib/api/client"
import { isClosed, isLive, toTeam, useAct, useApi, useInstance, useSession } from "@/lib/api/hooks"
import type { AdjustmentRow, Bracket as BracketData, CalendarPreview, League, Round, Season, Standings, Stats, TeamRef } from "@/lib/api/types"
import { Empty, formatDate, MatchList, Section, UrlTabs, type RowMatch } from "./common"
import { Loading, NotFound, Query, ScreenHeader } from "./shell"

const STATUS_LABEL: Record<string, string> = { borrador: "Borrador", inscripciones: "Inscripciones abiertas", calendario_borrador: "Calendario en borrador", en_curso: "En curso", liguilla: "Liguilla", cerrada: "Cerrada" }

/** Partidos de una jornada con los equipos completos (la API manda solo ids). */
export function roundRows(round: Round, teams: TeamRef[]): RowMatch[] {
  const t = (id: string) => {
    const x = teams.find((y) => y.id === id)
    return { id, name: x?.name ?? "Por definir", short: x?.short ?? "?", primaryColor: x?.primaryColor ?? "#888888", secondaryColor: x?.secondaryColor ?? "#ffffff" }
  }
  return round.matches.map((m) => ({ ...m, home: t(m.homeId), away: t(m.awayId) }))
}

// ---------------------------------------------------------------- lista

function LeagueCard({ league }: { league: League }) {
  const season = league.currentSeason
  const table = useApi<Standings>(["standings", season?.id], season ? `/seasons/${season.id}/standings` : null)
  const leader = table.data?.rows[0]
  return (
    <Link href={`/ligas/${league.id}`} className="group overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10 hover:ring-brand">
      <div className="pitch-stripes relative px-5 py-6 text-white">
        <div className="flex items-center gap-2">
          <ModalityBadge modality={league.modality} />
          <span className="text-sm text-white/80">{season ? `${season.name} · ${STATUS_LABEL[season.status]}` : "Sin temporada abierta"}</span>
        </div>
        <h2 className="font-display mt-2 text-4xl leading-none font-black">{league.name}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2 p-5 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Jornada</p>
          <p className="font-display text-3xl leading-none font-black">{table.data?.lastRound ?? "–"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Equipos</p>
          <p className="font-display text-3xl leading-none font-black">{table.data?.rows.length ?? "–"}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Líder</p>
          {leader && leader.pj > 0 ? <TeamBadge team={toTeam(leader.team)} size="sm" className="mt-1" /> : <p className="mt-1 text-muted-foreground">Sin partidos</p>}
        </div>
      </div>
    </Link>
  )
}

export function LeaguesScreen() {
  const { role } = useSession()
  const q = useApi<League[]>(["leagues"], "/leagues")
  return (
    <>
      <ScreenHeader
        title="Ligas"
        actions={
          role === "admin" && (
            <Button render={<Link href="/admin/nueva-liga" />} nativeButton={false}>
              <PlusIcon /> Nueva liga
            </Button>
          )
        }
      />
      <Query q={q}>
        {(leagues) =>
          leagues.length ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {leagues.map((l) => (
                <LeagueCard key={l.id} league={l} />
              ))}
            </div>
          ) : (
            <EmptyState icon={TrophyIcon} title="Aún no hay ligas" description={role === "admin" ? "Crea la primera: el calendario se genera solo." : "Vuelve pronto: la liga está por arrancar."} />
          )
        }
      </Query>
    </>
  )
}

// ---------------------------------------------------------------- tabla

function TableTab({ season }: { season: Season }) {
  const [round, setRound] = useState<number | null>(null)
  const [live, setLive] = useState(false)
  const full = useApi<Standings>(["standings", season.id], `/seasons/${season.id}/standings`)
  const q = useApi<Standings>(["standings", season.id, round, live], `/seasons/${season.id}/standings?${live ? "live=true" : round ? `round=${round}` : ""}`)
  const last = full.data?.lastRound ?? 0
  const totalRounds = (season.teams.filter((t) => t.status === "inscrito").length % 2 ? 1 : 0) + Math.max(season.teams.filter((t) => t.status === "inscrito").length - 1, 1)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">{last > 0 && <RoundSelector key={round ?? last} total={totalRounds * (season.config.doubleRound ? 2 : 1)} current={round ?? last} played={last} onChange={(r) => setRound(Math.min(r, last))} />}</div>
        {(season.status === "en_curso" || season.status === "liguilla") && (
          <div className="flex items-center gap-2">
            <Switch id="live-table" checked={live} onCheckedChange={setLive} />
            <Label htmlFor="live-table">Tabla en vivo</Label>
          </div>
        )}
      </div>
      <Query q={q}>
        {(t) => (
          <>
            <p className="text-sm text-muted-foreground">
              {live ? "Incluye los partidos que se están jugando." : round ? `Así estaba la tabla al terminar la jornada ${round}.` : "Tabla general."} Desempate: {t.tiebreakers.map((x) => ({ pts: "puntos", dg: "diferencia de goles", gf: "goles a favor", h2h: "enfrentamiento directo", fairplay: "fair play" })[x] ?? x).join(", ")}.
              {t.rows.some((r) => r.adjustment) && " Incluye ajustes de puntos (ver Reglas)."}
            </p>
            <StandingsTable rows={t.rows.map((r) => ({ team: r.team.name, href: `/equipos/${r.team.teamId}`, pj: r.pj, pg: r.pg, pe: r.pe, pp: r.pp, gf: r.gf, gc: r.gc, pts: r.pts, form: r.form }))} qualify={season.config.playoffs.qualified} relegate={season.config.promotion.relegated} />
          </>
        )}
      </Query>
    </div>
  )
}

// ---------------------------------------------------------------- jornadas

function RoundsTab({ season }: { season: Season }) {
  const q = useApi<Round[]>(["rounds", season.id], `/seasons/${season.id}/rounds`)
  const [shown, setShown] = useState<number | null>(null)
  return (
    <Query q={q}>
      {(rounds) => {
        const regular = rounds.filter((r) => r.phase === "regular")
        if (!regular.length) return <Empty>El calendario aún no se genera.</Empty>
        const played = regular.filter((r) => r.matches.length && r.matches.every((m) => isClosed(m.status) || m.status === "cancelado")).length
        const current = shown ?? Math.min(played + 1, regular.length)
        const round = regular.find((r) => r.number === current) ?? regular[0]!
        return (
          <div className="space-y-4">
            <RoundSelector key={current} total={regular.length} current={current} played={played} onChange={setShown} />
            <Section title={`Jornada ${round.number}`} action={<span className="text-sm text-muted-foreground">{formatDate(round.matches[0]?.date)}</span>}>
              <MatchList matches={roundRows(round, season.teams)} />
              {round.byeSeasonTeamId && <p className="text-sm text-muted-foreground">Descansa: {season.teams.find((t) => t.id === round.byeSeasonTeamId)?.name}</p>}
            </Section>
          </div>
        )
      }}
    </Query>
  )
}

// ---------------------------------------------------------------- liguilla

function PlayoffsTab({ season }: { season: Season }) {
  const q = useApi<BracketData>(["bracket", season.id], `/seasons/${season.id}/playoffs`)
  if (season.config.playoffs.qualified < 2) return <EmptyState icon={TrophyIcon} title="Esta temporada no tiene liguilla" description="El campeón es el primer lugar de la tabla al terminar todas las jornadas." />
  return (
    <Query q={q}>
      {(b) => {
        if (!b.phases.length) return <Empty>La liguilla se genera al terminar la fase regular. Clasifican los {season.config.playoffs.qualified} primeros.</Empty>
        const seed = (t: TeamRef) => t.id
        return (
          <div className="space-y-4">
            {b.champion && <ChampionBanner team={toTeam(b.champion)} season={season.name} runnerUp={b.runnerUp?.name ?? ""} third={b.third?.name ?? "—"} />}
            <p className="text-sm text-muted-foreground">
              {b.config.series === "mejor_de_3" ? "Series al mejor de 3." : "Partido único."} Empate: {{ penales: "penales", shootout: "shootouts", posicion_tabla: "avanza el mejor ubicado en la tabla" }[b.config.drawTiebreak]}.
            </p>
            <div className="rounded-2xl bg-muted/35 p-4">
              <Bracket
                champion={b.champion?.name}
                rounds={b.phases
                  .filter((p) => p.phase !== "tercer_lugar")
                  .map((p) => ({
                    round: p.name,
                    matches: p.series.map((x) => {
                      const last = x.games.filter((g) => isClosed(g.status)).at(-1)
                      const homeIsBetter = !last || last.homeId === x.better.id
                      const next = x.games.find((g) => !isClosed(g.status))
                      return {
                        when: next ? (next.date ? `${formatDate(next.date)}, ${next.time}` : "Fecha por definir") : undefined,
                        home: toTeam(x.better),
                        away: toTeam(x.worse),
                        homeSeed: x.slot * 2 + 1,
                        awaySeed: x.slot * 2 + 2,
                        ...(b.config.series === "mejor_de_3" ? { homeGoals: x.wins[seed(x.better)] ?? 0, awayGoals: x.wins[seed(x.worse)] ?? 0 } : last ? { homeGoals: homeIsBetter ? last.homeGoals : last.awayGoals, awayGoals: homeIsBetter ? last.awayGoals : last.homeGoals, homePens: (homeIsBetter ? last.homePens : last.awayPens) ?? undefined, awayPens: (homeIsBetter ? last.awayPens : last.homePens) ?? undefined } : {}),
                      }
                    }),
                  }))}
              />
            </div>
            {b.phases.map((p) => (
              <Section key={p.phase} title={p.name}>
                <MatchList
                  matches={p.series.flatMap((x) => x.games.map((g) => ({ id: g.id, home: g.homeId === x.better.id ? x.better : x.worse, away: g.homeId === x.better.id ? x.worse : x.better, homeGoals: g.homeGoals, awayGoals: g.awayGoals, status: g.status, date: g.date, time: g.time, field: g.field })))}
                />
              </Section>
            ))}
          </div>
        )
      }}
    </Query>
  )
}

// ---------------------------------------------------------------- estadísticas

function StatsTab({ season }: { season: Season }) {
  const q = useApi<Stats>(["stats", season.id], `/seasons/${season.id}/stats`)
  return (
    <Query q={q}>
      {(st) => (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>{st.scorers.length ? <TopScorers scorers={st.scorers.slice(0, 10).map((x) => ({ name: x.name, team: toTeam(x.team!), goals: x.value, pj: 0 }))} /> : <Empty>Aún no hay goles registrados.</Empty>}</div>
          <div className="space-y-6">
            {st.assists.length > 0 && (
              <Section title="Asistencias">
                <ol className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
                  {st.assists.slice(0, 5).map((a) => (
                    <li key={a.playerId} className="flex justify-between px-4 py-2 text-sm">
                      {a.name} <strong className="tabular-nums">{a.value}</strong>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
            <Section title="Fair play">
              <ol className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
                {st.fairPlay.map((f, i) => (
                  <li key={f.team.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="font-display w-5 text-lg font-black text-muted-foreground">{i + 1}</span>
                    <span className="flex-1">
                      <TeamBadge team={toTeam(f.team)} size="sm" />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {f.yellow} amarillas · {f.red} rojas
                    </span>
                    <strong className="w-8 text-right tabular-nums">{f.points}</strong>
                  </li>
                ))}
              </ol>
            </Section>
          </div>
        </div>
      )}
    </Query>
  )
}

// ---------------------------------------------------------------- reglas y ajustes

function RulesTab({ season }: { season: Season }) {
  const { role } = useSession()
  const act = useAct()
  const adj = useApi<AdjustmentRow[]>(["adjustments", season.id], `/seasons/${season.id}/adjustments`)
  const [c, setC] = useState(season.config)
  const [teamId, setTeamId] = useState("")
  const [points, setPoints] = useState("-3")
  const [reason, setReason] = useState("")
  const admin = role === "admin"
  const dirty = JSON.stringify(c) !== JSON.stringify(season.config)
  const teams = season.teams.filter((t) => t.status === "inscrito").map((t) => ({ value: t.id, label: t.name }))
  const num = (label: string, value: number, set: (n: number) => void, id: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" value={value} disabled={!admin} onChange={(e) => set(Number(e.target.value))} className="w-24" />
    </div>
  )
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h3 className="font-display text-xl font-extrabold">Puntos</h3>
        <div className="flex flex-wrap gap-4">
          {num("Victoria", c.points.win, (n) => setC({ ...c, points: { ...c.points, win: n } }), "r-win")}
          {num("Empate", c.points.draw, (n) => setC({ ...c, points: { ...c.points, draw: n } }), "r-draw")}
          {num("Derrota", c.points.loss, (n) => setC({ ...c, points: { ...c.points, loss: n } }), "r-loss")}
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <Label htmlFor="r-shoot">Penales en empate (+1 al ganador)</Label>
          <Switch id="r-shoot" disabled={!admin} checked={!!c.points.shootoutBonus} onCheckedChange={(v) => setC({ ...c, points: { ...c.points, shootoutBonus: v ? 1 : undefined } })} />
        </div>
        <h3 className="font-display pt-2 text-xl font-extrabold">Disciplina</h3>
        <div className="flex flex-wrap gap-4">
          {num("Amarillas que suspenden", c.discipline.yellowsForSuspension, (n) => setC({ ...c, discipline: { ...c.discipline, yellowsForSuspension: n } }), "r-y")}
          {num("Partidos por roja", c.discipline.redGames, (n) => setC({ ...c, discipline: { ...c.discipline, redGames: n } }), "r-r")}
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <Label htmlFor="r-blue">Tarjeta azul ({c.discipline.blueCard.minutes} min fuera)</Label>
          <Switch id="r-blue" disabled={!admin} checked={c.discipline.blueCard.enabled} onCheckedChange={(v) => setC({ ...c, discipline: { ...c.discipline, blueCard: { ...c.discipline.blueCard, enabled: v } } })} />
        </div>
        <h3 className="font-display pt-2 text-xl font-extrabold">Liguilla</h3>
        <p className="text-sm text-muted-foreground">
          Clasifican {c.playoffs.qualified || "ninguno"}. {c.playoffs.series === "mejor_de_3" ? "Al mejor de 3" : "Partido único"}. Mínimo de partidos asistidos: {c.playoffs.minAttendance || "sin mínimo"}. Descienden {c.promotion.relegated}.
        </p>
        {admin && (
          <Button disabled={!dirty} onClick={() => act(() => api(`/seasons/${season.id}`, { method: "PATCH", body: { config: c } }), { success: "Reglas guardadas. La tabla se recalculó.", invalidate: [["season"], ["standings"]] })}>
            Guardar reglas
          </Button>
        )}
      </section>
      <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h3 className="font-display text-xl font-extrabold">Ajustes de puntos</h3>
        <Query q={adj}>
          {(rows) =>
            rows.length ? (
              <ul className="divide-y rounded-xl border">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className={a.points < 0 ? "font-display text-xl font-black text-red-600" : "font-display text-xl font-black text-emerald-600"}>{a.points > 0 ? `+${a.points}` : a.points}</span>
                    <span className="flex-1">
                      <strong>{a.team}</strong>
                      <span className="block text-muted-foreground">{a.reason}</span>
                    </span>
                    {admin && (
                      <Button variant="ghost" size="icon-sm" aria-label="Quitar ajuste" onClick={() => act(() => api(`/adjustments/${a.id}`, { method: "DELETE" }), { invalidate: [["adjustments"], ["standings"]] })}>
                        <Trash2Icon />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Sin ajustes.</p>
            )
          }
        </Query>
        {admin && season.status !== "cerrada" && (
          <div className="space-y-2 rounded-xl bg-muted/50 p-3">
            <div className="grid grid-cols-[1fr_5rem] gap-2">
              <Select items={teams} value={teamId} onValueChange={(v) => v && setTeamId(v)}>
                <SelectTrigger className="w-full" aria-label="Equipo">
                  <SelectValue placeholder="Equipo" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" aria-label="Puntos" value={points} onChange={(e) => setPoints(e.target.value)} />
            </div>
            <Input placeholder="Motivo (p. ej. Alineación indebida en la jornada 5)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivo" />
            <Button
              size="sm"
              disabled={!teamId || !Number(points) || reason.trim().length < 5}
              onClick={async () => {
                const ok = await act(() => api(`/seasons/${season.id}/adjustments`, { body: { seasonTeamId: teamId, points: Number(points), reason } }), { success: "Ajuste aplicado", invalidate: [["adjustments"], ["standings"]] })
                if (ok) setReason("")
              }}
            >
              Aplicar ajuste
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- gestión de temporada (admin)

function ManageTab({ season }: { season: Season }) {
  const act = useAct()
  const router = useRouter()
  const [name, setName] = useState("")
  const preview = useApi<CalendarPreview>(["preview", season.id, season.teams.length], season.status === "inscripciones" || season.status === "calendario_borrador" ? `/seasons/${season.id}/calendar/preview` : null)
  const inv = [["season"], ["rounds"], ["standings"], ["bracket"], ["leagues"]]
  const enrolled = season.teams.filter((t) => t.status === "inscrito")
  const waiting = season.teams.filter((t) => t.status === "lista_espera")
  const open = season.status === "inscripciones" || season.status === "calendario_borrador"

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <span className="text-sm text-muted-foreground">Estado:</span>
        <strong>{STATUS_LABEL[season.status]}</strong>
        <span className="ml-auto flex flex-wrap gap-2">
          {open && (
            <Button variant="outline" onClick={() => act(() => api(`/seasons/${season.id}/calendar`, { method: "POST" }), { success: "Calendario generado en borrador: revísalo en Jornadas", invalidate: inv })}>
              <DicesIcon /> {season.status === "calendario_borrador" ? "Volver a generar" : "Generar calendario"}
            </Button>
          )}
          {season.status === "calendario_borrador" && (
            <Button onClick={() => act(() => api(`/seasons/${season.id}/publish`, { method: "POST" }), { success: "Calendario publicado. Avisamos a DT y árbitros.", invalidate: inv })}>
              <SendIcon /> Publicar
            </Button>
          )}
          {season.status === "en_curso" && season.config.playoffs.qualified >= 2 && (
            <Button onClick={() => act(() => api(`/seasons/${season.id}/playoffs`, { method: "POST" }), { success: "Liguilla generada: programa sus partidos", invalidate: inv })}>
              <SwordsIcon /> Generar liguilla
            </Button>
          )}
          {season.status === "liguilla" && (
            <Button onClick={() => act(async () => (await api<{ message?: string }>(`/seasons/${season.id}/playoffs/advance`, { method: "POST" })).message, { success: "Liguilla actualizada", invalidate: inv })}>
              <SwordsIcon /> Avanzar liguilla
            </Button>
          )}
          {(season.status === "liguilla" || (season.status === "en_curso" && season.config.playoffs.qualified < 2)) && (
            <Button variant="outline" onClick={() => act(() => api(`/seasons/${season.id}/close`, { method: "POST" }), { success: "Temporada cerrada", invalidate: inv })}>
              <CrownIcon /> Cerrar temporada
            </Button>
          )}
        </span>
      </div>

      {open && preview.data && (
        <p className={preview.data.capacity.fits ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
          {preview.data.capacity.fits ? `Caben ${preview.data.capacity.available} partidos por jornada; se necesitan ${preview.data.capacity.needed}. ${preview.data.rounds.length} jornadas.` : `Faltan ${preview.data.capacity.missing} horarios por jornada: agrega canchas, días u horarios.`}
          {preview.data.skippedWeeks.length > 0 && ` ${preview.data.skippedWeeks.length} semanas se recorren por festivos o bloqueos.`}
        </p>
      )}

      <Section title={`Equipos inscritos (${enrolled.length}/${season.config.slots})`}>
        <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {[...enrolled, ...waiting].map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex-1">
                <TeamBadge team={toTeam(t)} size="sm" />
              </span>
              {t.status === "lista_espera" && <span className="text-xs text-amber-700 dark:text-amber-400">Lista de espera</span>}
              {open && (
                <Button variant="ghost" size="icon-sm" aria-label={`Dar de baja a ${t.name}`} onClick={() => act(() => api(`/seasons/${season.id}/teams/${t.id}`, { method: "DELETE" }), { success: `${t.name} dado de baja`, invalidate: inv })}>
                  <Trash2Icon />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {open && (
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              const short = name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase() || "EQ"
              const ok = await act(() => api(`/seasons/${season.id}/teams`, { body: { team: { name: name.trim(), short, primaryColor: "#334155", secondaryColor: "#ffffff" } } }), { success: "Equipo inscrito", invalidate: inv })
              if (ok) setName("")
            }}
          >
            <Input placeholder="Nombre del equipo nuevo" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre del equipo" />
            <Button type="submit" disabled={name.trim().length < 2}>
              <PlusIcon /> Inscribir
            </Button>
          </form>
        )}
      </Section>
      {season.status === "cerrada" && (
        <Button variant="outline" onClick={() => router.push(`/admin/nueva-liga?liga=${season.leagueId}&desde=${season.id}`)}>
          <ListChecksIcon /> Abrir nueva temporada con estas reglas
        </Button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- detalle

export function LeagueScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { role } = useSession()
  const { data: inst } = useInstance()
  const league = useApi<League>(["league", id], `/leagues/${id}`)
  const seasonId = search.get("temporada") ?? league.data?.currentSeason?.id ?? league.data?.seasons?.at(-1)?.id
  const season = useApi<Season>(["season", seasonId], seasonId ? `/seasons/${seasonId}` : null)
  const rounds = useApi<Round[]>(["rounds", seasonId], seasonId ? `/seasons/${seasonId}/rounds` : null)
  const modules = inst?.setupDone ? inst.modules : undefined

  if (league.error && (league.error as { status?: number }).status === 404) return <NotFound what="esta liga" href="/ligas" label="Ver ligas" />
  if (league.isLoading || (seasonId && season.isLoading)) return <Loading />
  if (!league.data) return null
  const l = league.data
  const s = season.data

  const tabs = [
    { id: "tabla", label: "Tabla" },
    { id: "jornadas", label: "Jornadas" },
    ...(modules?.liguilla !== false ? [{ id: "liguilla", label: "Liguilla" }] : []),
    ...(modules?.estadisticas !== false ? [{ id: "estadisticas", label: "Estadísticas" }] : []),
    { id: "equipos", label: "Equipos" },
    { id: "reglas", label: "Reglas" },
    ...(role === "admin" ? [{ id: "temporada", label: "Temporada" }] : []),
  ]
  const requested = search.get("tab") ?? "tabla"
  const tab = tabs.some((t) => t.id === requested) ? requested : "tabla"
  const all = (rounds.data ?? []).flatMap((r) => roundRows(r, s?.teams ?? []).map((m) => ({ ...m, round: r })))
  const featured = all.find((m) => isLive(m.status)) ?? all.filter((m) => !isClosed(m.status) && m.date).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0]
  const setTab = (t: string) => router.replace(`/ligas/${l.id}?tab=${t}${search.get("temporada") ? `&temporada=${search.get("temporada")}` : ""}`, { scroll: false })

  return (
    <div className="space-y-6">
      <Link href="/ligas" className="text-sm text-muted-foreground hover:text-foreground">
        ← Ligas
      </Link>
      {featured ? (
        <Link href={`/partidos/${featured.id}`} className="block">
          <LeagueHeroBanner
            league={l.name}
            season={`${s?.name ?? ""} · ${STATUS_LABEL[s?.status ?? "borrador"]}`}
            round={featured.round.phase === "regular" ? `Jornada ${featured.round.number}` : "Liguilla"}
            match={{ home: toTeam(featured.home), away: toTeam(featured.away), time: isLive(featured.status) ? `${featured.homeGoals}-${featured.awayGoals}` : (featured.time ?? ""), field: `${featured.field ?? ""}, ${formatDate(featured.date, { weekday: "short", day: "numeric", month: "short" })}` }}
          />
        </Link>
      ) : (
        <ScreenHeader title={l.name} description={s ? `${s.name} · ${STATUS_LABEL[s.status]}` : "Sin temporada"} />
      )}

      {(l.seasons?.length ?? 0) > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          {l.seasons!.map((x) => (
            <Link key={x.id} href={`/ligas/${l.id}?tab=${tab}&temporada=${x.id}`} className={x.id === seasonId ? "rounded-full bg-foreground px-3 py-1 text-background" : "rounded-full px-3 py-1 ring-1 ring-foreground/15"}>
              {x.name}
            </Link>
          ))}
        </div>
      )}

      {!s ? (
        <EmptyState icon={TrophyIcon} title="Sin temporada" description="Esta liga aún no tiene temporada." />
      ) : (
        <>
          <UrlTabs tabs={tabs} active={tab} onChange={setTab} />
          {tab === "tabla" && <TableTab season={s} />}
          {tab === "jornadas" && <RoundsTab season={s} />}
          {tab === "liguilla" && <PlayoffsTab season={s} />}
          {tab === "estadisticas" && <StatsTab season={s} />}
          {tab === "equipos" && <TeamsTab season={s} league={l} />}
          {tab === "reglas" && <RulesTab key={JSON.stringify(s.config)} season={s} />}
          {tab === "temporada" && <ManageTab season={s} />}
        </>
      )}
    </div>
  )
}

function TeamsTab({ season, league }: { season: Season; league: League }) {
  const q = useApi<Standings>(["standings", season.id], `/seasons/${season.id}/standings`)
  return (
    <Query q={q}>
      {(t) => (
        <div className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {t.rows.map((r) => (
            <Link key={r.teamId} href={`/equipos/${r.team.teamId}`} className="block">
              <TeamCard qualifyLimit={season.config.playoffs.qualified} data={{ team: toTeam(r.team), league: league.name, modality: league.modality, position: r.position, points: r.pts, dg: r.dg, coach: "", players: 0, form: r.form }} />
            </Link>
          ))}
        </div>
      )}
    </Query>
  )
}
