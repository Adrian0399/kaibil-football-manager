"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { CrownIcon, DicesIcon, PlusIcon, SwordsIcon, Trash2Icon, TrophyIcon } from "lucide-react"
import { toast } from "sonner"
import { playoffSeeds } from "@kaibil/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChampionBanner, LeagueHeroBanner } from "@/components/sport/banners/banners"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { Bracket } from "@/components/sport/competition/bracket"
import { RoundSelector } from "@/components/sport/competition/round-selector"
import { StandingsTable } from "@/components/sport/competition/standings-table"
import { TopScorers } from "@/components/sport/competition/top-scorers"
import { TeamCard } from "@/components/sport/teams/team-card"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { addDays, uid } from "@/lib/proto/seed"
import {
  currentRound,
  formatDate,
  FINISHED,
  knockoutWinner,
  lastPlayedRound,
  leagueBracket,
  leagueMatches,
  leagueOf,
  PHASE_NAMES,
  playoffMatches,
  referees,
  regularDone,
  regularMatches,
  scorers,
  standings,
  toTableRows,
  whoName,
} from "@/lib/proto/selectors"
import { stamp, useProto } from "@/lib/proto/store"
import type { LeagueRec, MatchRec, Phase, ProtoView } from "@/lib/proto/types"
import { MatchList, Section, UrlTabs } from "./common"
import { NotFound, ScreenHeader } from "./shell"

export function LeaguesScreen() {
  const { state } = useProto()
  return (
    <>
      <ScreenHeader
        title="Ligas"
        description={`${state.leagues.length} ${state.leagues.length === 1 ? "liga activa" : "ligas activas"} en ${state.config.name}`}
        actions={
          state.role === "admin" && (
            <Button render={<Link href="/admin/nueva-liga" />} nativeButton={false}>
              <PlusIcon /> Nueva liga
            </Button>
          )
        }
      />
      {state.leagues.length === 0 && (
        <EmptyState
          icon={TrophyIcon}
          title="Aún no hay ligas"
          description={state.role === "admin" ? "Crea la primera: el calendario se genera solo." : "Vuelve pronto: la liga está por arrancar."}
          action={state.role === "admin" && <Button render={<Link href="/admin/nueva-liga" />} nativeButton={false}>Nueva liga</Button>}
        />
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {state.leagues.map((l) => {
          const rows = standings(state, l.id)
          const leader = l.champion ? state.teams[l.champion.first] : rows[0] && rows[0].pj > 0 ? state.teams[rows[0].teamId] : undefined
          const cr = currentRound(state, l.id)
          const venue = state.venues.find((v) => v.id === l.venueId)
          const played = regularMatches(state, l.id).filter((m) => FINISHED.has(m.status)).length
          const total = regularMatches(state, l.id).length
          return (
            <Link key={l.id} href={`/ligas/${l.id}`} className="group overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10 hover:ring-brand">
              <div className="pitch-stripes relative px-5 py-6 text-white">
                <div className="flex items-center gap-2">
                  <ModalityBadge modality={l.modality} />
                  <span className="text-sm text-white/80">
                    {l.season} · {l.category}
                  </span>
                </div>
                <h2 className="font-display mt-2 text-4xl leading-none font-black">{l.name}</h2>
                <p className="mt-1 text-sm text-white/80">{venue?.name ?? "Sede por definir"}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 p-5 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">{played === total && total ? "Fase" : "Jornada"}</p>
                  <p className="font-display text-3xl leading-none font-black">
                    {played === total && total ? (l.champion ? "Final" : "Liguilla") : cr}
                    {!(played === total && total) && <span className="text-lg text-muted-foreground">/{l.totalRounds}</span>}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Equipos</p>
                  <p className="font-display text-3xl leading-none font-black">{l.teamIds.length}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{l.champion ? "Campeón" : "Líder"}</p>
                  {leader ? <TeamBadge team={leader} size="sm" className="mt-1" /> : <p className="mt-1 text-muted-foreground">Sin partidos</p>}
                </div>
              </div>
              <div className="h-1.5 bg-muted">
                <div className="h-full bg-brand" style={{ width: `${total ? (played / total) * 100 : 0}%` }} />
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- liguilla

const phaseFor: Record<number, Phase> = { 8: "cuartos", 4: "semi", 2: "final" }
const nextPhase: Partial<Record<Phase, Phase>> = { cuartos: "semi", semi: "final" }

function playoffSlot(state: ProtoView, league: LeagueRec, i: number, after: string): Pick<MatchRec, "date" | "time" | "field" | "refereeId"> {
  const refs = referees(state)
  const slots = league.times.flatMap((time) => league.fields.map((field) => ({ time, field })))
  const s = slots[i % slots.length] ?? { time: "19:00", field: league.fields[0] ?? "Cancha 1" }
  return { date: addDays(after, 7), time: s.time, field: s.field, refereeId: refs[i % Math.max(refs.length, 1)]?.id ?? "" }
}

function newMatch(league: LeagueRec, phase: Phase, round: number, homeId: string, awayId: string, slot: Pick<MatchRec, "date" | "time" | "field" | "refereeId">): MatchRec {
  return { id: uid(`${league.id}-${phase}`), leagueId: league.id, round, phase, homeId, awayId, ...slot, status: "programado", period: "previo", homeGoals: 0, awayGoals: 0, events: [], checkIn: { home: [], away: [] }, signed: false }
}

function PlayoffPanel({ league }: { league: LeagueRec }) {
  const { state, dispatch } = useProto()
  const admin = state.role === "admin"
  const done = regularDone(state, league.id)
  const po = playoffMatches(state, league.id)
  const last = [...leagueMatches(state, league.id)].sort((a, b) => b.date.localeCompare(a.date))[0]
  const rows = standings(state, league.id)
  const phases: Phase[] = ["cuartos", "semi", "final"]
  const current = [...phases].reverse().find((p) => po.some((m) => m.phase === p))
  const currentMatches = po.filter((m) => m.phase === current)
  const currentDone = currentMatches.length > 0 && currentMatches.every((m) => FINISHED.has(m.status))
  const round = Math.max(league.totalRounds, ...leagueMatches(state, league.id).map((m) => m.round)) + 1
  const champion = league.champion

  const generate = () => {
    const first = phaseFor[league.qualify] ?? "final"
    const pairs = playoffSeeds(rows, league.qualify)
    const matches = pairs.map(([a, b], i) => newMatch(league, first, round, a.teamId, b.teamId, playoffSlot(state, league, i, last!.date)))
    dispatch({ type: "addMatches", leagueId: league.id, matches, at: stamp(), who: whoName(state), label: `generó la liguilla de ${league.name}` })
    toast.success(`${PHASE_NAMES[first]} generados`)
  }

  const advance = () => {
    const ph = nextPhase[current!]!
    const winners = currentMatches.map((m) => knockoutWinner(state, m))
    const seed = (id: string) => rows.findIndex((r) => r.teamId === id)
    const matches: MatchRec[] = []
    for (let i = 0; i < winners.length; i += 2) {
      const [a, b] = [winners[i]!, winners[i + 1]!].sort((x, y) => seed(x) - seed(y))
      matches.push(newMatch(league, ph, round, a!, b!, playoffSlot(state, league, i / 2, last!.date)))
    }
    dispatch({ type: "addMatches", leagueId: league.id, matches, at: stamp(), who: whoName(state), label: `generó ${PHASE_NAMES[ph].toLowerCase()} de ${league.name}` })
    toast.success(`${PHASE_NAMES[ph]} generadas`)
  }

  const crown = () => {
    const final = currentMatches[0]!
    const first = knockoutWinner(state, final)
    const second = first === final.homeId ? final.awayId : final.homeId
    const semiLosers = po.filter((m) => m.phase === "semi").map((m) => (knockoutWinner(state, m) === m.homeId ? m.awayId : m.homeId))
    const third = semiLosers.sort((a, b) => rows.findIndex((r) => r.teamId === a) - rows.findIndex((r) => r.teamId === b))[0]
    dispatch({ type: "setChampion", leagueId: league.id, champion: { first, second, third }, at: stamp() })
    toast.success(`¡${state.teams[first]?.name} campeón!`)
  }

  if (league.qualify < 2) {
    return <EmptyState icon={TrophyIcon} title="Esta liga no tiene liguilla" description="El campeón es el primer lugar de la tabla al terminar todas las jornadas." />
  }

  return (
    <div className="space-y-4">
      {champion && <ChampionBanner team={state.teams[champion.first]!} season={league.season} runnerUp={state.teams[champion.second]?.name ?? ""} third={champion.third ? (state.teams[champion.third]?.name ?? "") : "—"} />}
      <p className="text-sm text-muted-foreground">
        {po.length
          ? `Partido único por ronda. En empate avanza el mejor ubicado en la tabla.`
          : done
            ? "La fase regular terminó. Los cruces salen de la tabla final."
            : `Liguilla proyectada: si la temporada terminara hoy, así quedarían los cruces. Clasifican los ${league.qualify} primeros.`}
      </p>
      {admin && !champion && (
        <div className="flex flex-wrap gap-2">
          {done && !po.length && (
            <Button onClick={generate}>
              <SwordsIcon /> Generar liguilla
            </Button>
          )}
          {currentDone && current !== "final" && (
            <Button onClick={advance}>
              <SwordsIcon /> Generar {PHASE_NAMES[nextPhase[current!]!].toLowerCase()}
            </Button>
          )}
          {currentDone && current === "final" && (
            <Button onClick={crown}>
              <CrownIcon /> Coronar campeón
            </Button>
          )}
          {po.length > 0 && !currentDone && (
            <>
              <Button
                variant="outline"
                title="Solo en la demo: juega la ronda con resultados aleatorios"
                onClick={() => {
                  dispatch({ type: "simulateRound", leagueId: league.id, round: currentMatches[0]!.round, at: stamp(), who: whoName(state) })
                  toast.success(`${PHASE_NAMES[current!]} simulada`)
                }}
              >
                <DicesIcon /> Simular {PHASE_NAMES[current!].toLowerCase()} (demo)
              </Button>
              <p className="w-full text-sm text-muted-foreground">Cuando se firmen las cédulas de {PHASE_NAMES[current!].toLowerCase()} podrás generar la siguiente ronda.</p>
            </>
          )}
        </div>
      )}
      <div className="rounded-2xl bg-muted/35 p-4">
        <Bracket rounds={leagueBracket(state, league.id)} />
      </div>
      {po.length > 0 && <MatchList matches={[...po].sort((a, b) => phases.indexOf(b.phase) - phases.indexOf(a.phase))} />}
    </div>
  )
}

// ---------------------------------------------------------------- reglas

function RulesPanel({ league }: { league: LeagueRec }) {
  const { state, dispatch } = useProto()
  const admin = state.role === "admin"
  const [l, setL] = useState(league)
  const [teamId, setTeamId] = useState("")
  const [points, setPoints] = useState("-3")
  const [reason, setReason] = useState("")
  const dirty = JSON.stringify(l) !== JSON.stringify(league)
  const adjustments = state.adjustments.filter((a) => a.leagueId === league.id)
  const teams = league.teamIds.map((id) => ({ value: id, label: state.teams[id]?.name ?? id }))
  const num = (v: string, d: number) => (Number.isFinite(Number(v)) && v !== "" ? Number(v) : d)

  const field = (label: string, value: number, onChange: (n: number) => void, id: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" value={value} disabled={!admin} onChange={(e) => onChange(num(e.target.value, value))} className="w-24" />
    </div>
  )

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h3 className="font-display text-xl font-extrabold">Puntos y formato</h3>
        <div className="flex flex-wrap gap-4">
          {field("Victoria", l.points.win, (n) => setL({ ...l, points: { ...l.points, win: n } }), "rl-win")}
          {field("Empate", l.points.draw, (n) => setL({ ...l, points: { ...l.points, draw: n } }), "rl-draw")}
          {field("Derrota", l.points.loss, (n) => setL({ ...l, points: { ...l.points, loss: n } }), "rl-loss")}
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <Label htmlFor="rl-shoot">Penales en empate (+1)</Label>
            <p className="text-xs text-muted-foreground">Punto extra al ganador de la tanda.</p>
          </div>
          <Switch id="rl-shoot" disabled={!admin} checked={!!l.points.shootoutBonus} onCheckedChange={(v) => setL({ ...l, points: { ...l.points, shootoutBonus: v ? 1 : undefined } })} />
        </div>
        <div className="flex flex-wrap gap-4">
          {field("Clasifican a liguilla", l.qualify, (n) => setL({ ...l, qualify: [0, 2, 4, 8].includes(n) ? n : l.qualify }), "rl-q")}
          {field("Descienden", l.relegate, (n) => setL({ ...l, relegate: Math.max(0, Math.min(3, n)) }), "rl-r")}
        </div>
        <h3 className="font-display pt-2 text-xl font-extrabold">Disciplina</h3>
        <div className="flex flex-wrap gap-4">
          {field("Amarillas que suspenden", l.discipline.yellowsForSuspension, (n) => setL({ ...l, discipline: { ...l.discipline, yellowsForSuspension: Math.max(1, n) } }), "rl-y")}
          {field("Partidos por roja", l.discipline.redGames, (n) => setL({ ...l, discipline: { ...l.discipline, redGames: Math.max(1, n) } }), "rl-red")}
        </div>
        <div className="rounded-lg bg-muted/60 p-3 text-sm">
          <p className="font-semibold">Desempate en la tabla</p>
          <p className="text-muted-foreground">Puntos, diferencia de goles, goles a favor, enfrentamiento directo.</p>
        </div>
        {admin && (
          <Button
            disabled={!dirty}
            onClick={() => {
              dispatch({ type: "updateLeague", leagueId: league.id, patch: { points: l.points, qualify: l.qualify, relegate: l.relegate, discipline: l.discipline }, at: stamp(), who: whoName(state) })
              toast.success("Reglas guardadas. La tabla se recalculó.")
            }}
          >
            Guardar reglas
          </Button>
        )}
      </section>

      <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
        <h3 className="font-display text-xl font-extrabold">Ajustes de puntos</h3>
        <p className="text-sm text-muted-foreground">Restas o sumas manuales por sanción, con motivo visible para todos.</p>
        {adjustments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin ajustes.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {adjustments.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className={a.points < 0 ? "font-display text-xl font-black text-red-600" : "font-display text-xl font-black text-emerald-600"}>
                  {a.points > 0 ? "+" : ""}
                  {a.points}
                </span>
                <span className="flex-1">
                  <strong>{state.teams[a.teamId]?.name}</strong>
                  <span className="block text-muted-foreground">{a.reason}</span>
                </span>
                {admin && (
                  <Button variant="ghost" size="icon-sm" aria-label="Quitar ajuste" onClick={() => dispatch({ type: "removeAdjustment", id: a.id })}>
                    <Trash2Icon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {admin && (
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
              onClick={() => {
                dispatch({ type: "addAdjustment", adjustment: { id: uid("adj"), leagueId: league.id, teamId, points: Number(points), reason: reason.trim(), at: stamp() }, who: whoName(state) })
                setReason("")
                toast.success("Ajuste aplicado a la tabla")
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

// ---------------------------------------------------------------- detalle

export function LeagueScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { state, dispatch } = useProto()
  const league = leagueOf(state, id)
  const lastPlayed = league ? lastPlayedRound(state, league.id) : 0
  const [round, setRound] = useState<number | null>(null)
  const [includeLive, setIncludeLive] = useState(false)
  const [fixtureRound, setFixtureRound] = useState<number | null>(null)

  if (!league) return <NotFound what="esta liga" href="/ligas" label="Ver ligas" />

  const tabs = [
    { id: "tabla", label: "Tabla" },
    { id: "jornadas", label: "Jornadas" },
    ...(state.config.modules.liguilla ? [{ id: "liguilla", label: "Liguilla" }] : []),
    ...(state.config.modules.estadisticas ? [{ id: "goleo", label: "Goleo" }] : []),
    { id: "equipos", label: "Equipos" },
    { id: "reglas", label: "Reglas" },
  ]
  const requested = search.get("tab") ?? "tabla"
  const tab = tabs.some((t) => t.id === requested) ? requested : "tabla"
  const cr = currentRound(state, league.id)
  const matches = regularMatches(state, league.id)
  const all = leagueMatches(state, league.id)
  const tableRound = round ?? Math.max(lastPlayed, 1)
  const live = all.filter((m) => m.status === "en-vivo" || m.status === "medio-tiempo")
  const rows = standings(state, league.id, includeLive ? undefined : tableRound, includeLive)
  const featured = live[0] ?? all.filter((m) => !FINISHED.has(m.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] ?? all[all.length - 1]
  const shownRound = Math.min(fixtureRound ?? cr, league.totalRounds)
  const goleo = scorers(state, league.id)
  const roundMatches = matches.filter((m) => m.round === shownRound).sort((a, b) => a.time.localeCompare(b.time) || a.field.localeCompare(b.field))
  const roundPending = roundMatches.some((m) => !m.signed && m.status !== "en-vivo" && m.status !== "medio-tiempo")
  const venue = state.venues.find((v) => v.id === league.venueId)

  const setTab = (t: string) => router.replace(`/ligas/${league.id}?tab=${t}`, { scroll: false })

  return (
    <div className="space-y-6">
      <Link href="/ligas" className="text-sm text-muted-foreground hover:text-foreground">
        ← Ligas
      </Link>
      {featured ? (
        <Link href={`/partidos/${featured.id}`} className="block">
          <LeagueHeroBanner
            league={league.name}
            season={`${league.season} · ${league.category}`}
            round={league.champion ? `Campeón: ${state.teams[league.champion.first]?.name}` : featured.phase === "regular" ? `Jornada ${cr} de ${league.totalRounds}${live.length ? `, ${live.length} en vivo` : ""}` : PHASE_NAMES[featured.phase]}
            match={{
              home: state.teams[featured.homeId]!,
              away: state.teams[featured.awayId]!,
              time: featured.status === "en-vivo" || FINISHED.has(featured.status) ? `${featured.homeGoals}-${featured.awayGoals}` : featured.time,
              field: `${featured.field}, ${formatDate(featured.date, { weekday: "short", day: "numeric", month: "short" })}`,
            }}
          />
        </Link>
      ) : (
        <ScreenHeader title={league.name} description={venue?.name} />
      )}

      <UrlTabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === "tabla" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <RoundSelector key={tableRound} total={league.totalRounds} current={tableRound} played={lastPlayed} onChange={(r) => setRound(Math.min(r, Math.max(lastPlayed, 1)))} />
            </div>
            {live.length > 0 && (
              <div className="flex items-center gap-2">
                <Switch id="live-table" checked={includeLive} onCheckedChange={setIncludeLive} />
                <Label htmlFor="live-table">Tabla en vivo</Label>
              </div>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {includeLive ? "Incluye los partidos que se están jugando ahora. Cambia con cada gol." : `Así estaba la tabla al terminar la jornada ${tableRound}.`}
            {state.adjustments.some((a) => a.leagueId === league.id) && " Incluye ajustes de puntos (ver Reglas)."}
          </p>
          <StandingsTable rows={toTableRows(state, rows)} qualify={league.qualify} relegate={league.relegate} />
        </div>
      )}

      {tab === "jornadas" && (
        <div className="space-y-4">
          <RoundSelector key={shownRound} total={league.totalRounds} current={shownRound} played={lastPlayed} onChange={setFixtureRound} />
          <Section
            title={`Jornada ${shownRound}`}
            action={
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">{roundMatches[0] ? formatDate(roundMatches[0].date) : ""}</span>
                {state.role === "admin" && roundPending && (
                  <Button
                    size="sm"
                    variant="outline"
                    title="Solo en la demo: juega la jornada con resultados aleatorios"
                    onClick={() => {
                      dispatch({ type: "simulateRound", leagueId: league.id, round: shownRound, at: stamp(), who: whoName(state) })
                      toast.success(`Jornada ${shownRound} simulada`)
                    }}
                  >
                    <DicesIcon /> Simular (demo)
                  </Button>
                )}
              </div>
            }
          >
            <MatchList matches={roundMatches} />
            {state.role === "admin" && <p className="text-xs text-muted-foreground">Para mover un partido de horario, cancha o árbitro, ábrelo y usa “Reprogramar”.</p>}
          </Section>
        </div>
      )}

      {tab === "liguilla" && <PlayoffPanel league={league} />}

      {tab === "goleo" && <div className="max-w-2xl">{goleo.length ? <TopScorers scorers={goleo.slice(0, 10)} /> : <p className="text-muted-foreground">Aún no hay goles registrados.</p>}</div>}

      {tab === "equipos" && (
        <div className="grid gap-5 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {standings(state, league.id).map((r, i) => {
            const team = state.teams[r.teamId]!
            return (
              <Link key={r.teamId} href={`/equipos/${r.teamId}`} className="block">
                <TeamCard qualifyLimit={league.qualify} data={{ team, league: league.name, modality: league.modality, position: i + 1, points: r.pts, dg: r.dg, coach: team.coach, players: team.playerIds.length, form: r.form }} />
              </Link>
            )
          })}
        </div>
      )}

      {tab === "reglas" && <RulesPanel key={JSON.stringify(league)} league={league} />}
    </div>
  )
}
