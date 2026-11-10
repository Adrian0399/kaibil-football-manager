"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { AlertTriangleIcon, CalendarClockIcon, CheckCircle2Icon, GavelIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { Textarea } from "@/components/ui/textarea"
import { MatchReport } from "@/components/sport/matches/match-report"
import { MatchTimeline } from "@/components/sport/matches/match-timeline"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { LineupPitch } from "@/components/sport/teams/lineup-pitch"
import { uid } from "@/lib/proto/seed"
import { clockLabel, formatDate, leagueOf, PHASE_NAMES, refName, referees, scoreFromEvents, shortName, toTimeline, whoName } from "@/lib/proto/selectors"
import { stamp, useNow, useProto } from "@/lib/proto/store"
import type { EventRec, LeagueRec, MatchRec, ProtoState, ProtoView } from "@/lib/proto/types"
import { UrlTabs } from "./common"
import { NotFound } from "./shell"

const formationsByModality: Record<string, string> = { "5v5": "5v5 1-2-1-1", "6v6": "6v6 1-2-2-1", "7v7": "7v7 1-3-2-1", "9v9": "9v9 1-3-3-2", "11v11": "11v11 1-4-4-2" }

export function reportSides(state: ProtoState, m: MatchRec) {
  const side = (s: "local" | "visita") => {
    const teamId = s === "local" ? m.homeId : m.awayId
    const evs = m.events.filter((e) => e.side === s)
    const goals = evs.filter((e) => e.type === "gol" || e.type === "penal")
    const count = new Map<string, number>()
    goals.forEach((g) => count.set(g.playerId, (count.get(g.playerId) ?? 0) + 1))
    return {
      team: state.teams[teamId]!,
      goals: s === "local" ? m.homeGoals : m.awayGoals,
      scorers: [...count.entries()].map(([pid, n]) => `${shortName(state.players[pid]?.name ?? "")}${n > 1 ? ` (${n})` : ""}`),
      yellow: evs.filter((e) => e.type === "amarilla").map((e) => shortName(state.players[e.playerId]?.name ?? "")),
      red: evs.filter((e) => e.type === "roja").map((e) => shortName(state.players[e.playerId]?.name ?? "")),
      signed: m.signed,
    }
  }
  return { home: side("local"), away: side("visita") }
}

export function canReferee(state: ProtoView, m: MatchRec) {
  return state.role === "admin" || (state.role === "arbitro" && m.refereeId === state.userId)
}

function lineupFor(state: ProtoState, m: MatchRec, league: LeagueRec, side: "home" | "away") {
  const team = state.teams[side === "home" ? m.homeId : m.awayId]!
  const ids = m.checkIn[side].length ? m.checkIn[side] : team.lineup.length ? team.lineup : team.playerIds
  const order = { POR: 0, DEF: 1, MED: 2, DEL: 3 }
  const players = ids
    .map((id) => state.players[id]!)
    .filter(Boolean)
    .sort((a, b) => order[a.position] - order[b.position])
    .map((p) => ({ number: p.number, name: p.name.split(" ").slice(-1)[0] ?? p.name }))
  return { team, formation: team.formation || formationsByModality[league.modality] || "7v7 1-3-2-1", players }
}

/** Conflictos al mover un partido (ROADMAP 5.2): cancha ocupada, cancha bloqueada, árbitro traslapado, equipo con dos partidos ese día. */
export function scheduleConflicts(state: ProtoState, match: MatchRec, date: string, time: string, field: string, refereeId: string) {
  const out: { level: "error" | "aviso"; text: string }[] = []
  const league = leagueOf(state, match.leagueId)
  const others = state.matches.filter((m) => m.id !== match.id && m.date === date)
  const sameSlot = others.filter((m) => m.time === time)
  const venueLeagues = new Set(state.leagues.filter((l) => l.venueId === league?.venueId).map((l) => l.id))
  const clash = sameSlot.find((m) => m.field === field && venueLeagues.has(m.leagueId))
  if (clash) out.push({ level: "error", text: `${field} ya tiene ${state.teams[clash.homeId]?.name} vs ${state.teams[clash.awayId]?.name} a las ${time}.` })
  const block = state.blocks.find((b) => b.venueId === league?.venueId && b.field === field && b.date === date)
  if (block) out.push({ level: "error", text: `${field} está bloqueada ese día: ${block.reason}.` })
  const ref = sameSlot.find((m) => m.refereeId === refereeId)
  if (ref) out.push({ level: "error", text: `${refName(state, { ...match, refereeId })} ya arbitra otro partido a las ${time}.` })
  const team = others.find((m) => [m.homeId, m.awayId].some((t) => t === match.homeId || t === match.awayId))
  if (team) out.push({ level: "aviso", text: `Uno de los equipos ya juega ese día a las ${team.time}.` })
  // Jugadores con equipos en otras ligas a la misma hora
  const players = new Set([...state.teams[match.homeId]!.playerIds, ...state.teams[match.awayId]!.playerIds])
  for (const m of sameSlot.filter((x) => x.leagueId !== match.leagueId)) {
    const shared = [...state.teams[m.homeId]!.playerIds, ...state.teams[m.awayId]!.playerIds].filter((p) => players.has(p))
    if (shared.length) out.push({ level: "aviso", text: `${state.players[shared[0]!]?.name} juega a la misma hora en ${leagueOf(state, m.leagueId)?.name}.` })
  }
  return out
}

function RescheduleSheet({ match, league }: { match: MatchRec; league: LeagueRec }) {
  const { state, dispatch } = useProto()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(match.date)
  const [time, setTime] = useState(match.time)
  const [refereeId, setRefereeId] = useState(match.refereeId)
  const venue = state.venues.find((v) => v.id === league.venueId)
  const fields = (venue?.fields.map((f) => f.name) ?? league.fields).map((f) => ({ label: f, value: f }))
  const refs = referees(state).map((u) => ({ label: u.name, value: u.id }))
  const [field, setField] = useState(match.field)
  const conflicts = scheduleConflicts(state, match, date, time, field, refereeId)
  const blocking = conflicts.some((c) => c.level === "error")

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" />}>
        <CalendarClockIcon /> Reprogramar o asignar árbitro
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Editar partido</SheetTitle>
          <SheetDescription>Los equipos, el árbitro y los jugadores reciben un aviso con el cambio.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="r-date">Fecha</Label>
              <Input id="r-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-time">Hora</Label>
              <Input id="r-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Cancha</Label>
            <Select items={fields} value={field} onValueChange={(v) => v && setField(v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fields.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Árbitro</Label>
            <Select items={refs} value={refereeId} onValueChange={(v) => v && setRefereeId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {refs.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {conflicts.length > 0 ? (
            <ul className="space-y-2">
              {conflicts.map((c) => (
                <li key={c.text} className={cn("flex gap-2 rounded-lg p-2.5 text-sm", c.level === "error" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-800 dark:text-amber-300")}>
                  <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" /> {c.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2Icon className="size-4" /> Sin conflictos de cancha, árbitro ni equipos.
            </p>
          )}
        </div>
        <SheetFooter>
          <Button
            disabled={blocking}
            onClick={() => {
              dispatch({ type: "reschedule", matchId: match.id, date, time, field, refereeId, at: stamp(), who: whoName(state) })
              setOpen(false)
              toast.success("Cambios guardados. Avisamos a los equipos y al árbitro.")
            }}
          >
            Guardar cambios
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/** Corrección de un resultado ya validado (solo admin, con motivo y bitácora). */
function CorrectSheet({ match }: { match: MatchRec }) {
  const { state, dispatch } = useProto()
  const [open, setOpen] = useState(false)
  const [events, setEvents] = useState<EventRec[]>(match.events)
  const [reason, setReason] = useState("")
  const [side, setSide] = useState<"local" | "visita">("local")
  const [playerId, setPlayerId] = useState("")
  const team = state.teams[side === "local" ? match.homeId : match.awayId]!
  const options = team.playerIds.map((pid) => ({ value: pid, label: `${state.players[pid]?.number} ${state.players[pid]?.name}` }))
  const score = scoreFromEvents(events)
  const label: Record<string, string> = { gol: "Gol", penal: "Penal", autogol: "Autogol", amarilla: "Amarilla", roja: "Roja", cambio: "Cambio" }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setEvents(match.events)
      }}
    >
      <SheetTrigger render={<Button variant="outline" />}>
        <PencilIcon /> Corregir resultado
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Corregir resultado</SheetTitle>
          <SheetDescription>Queda en la bitácora con el motivo. La tabla y el goleo se recalculan.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <p className="font-display text-center text-5xl font-black tabular-nums">
            {score.home}-{score.away}
          </p>
          <ul className="divide-y rounded-xl border text-sm">
            {events.length === 0 && <li className="p-3 text-muted-foreground">Sin eventos.</li>}
            {events.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-2">
                <span className="w-16 text-xs text-muted-foreground">{label[e.type]}</span>
                <span className="flex-1 truncate">
                  {state.players[e.playerId]?.name} <span className="text-muted-foreground">({e.side === "local" ? state.teams[match.homeId]?.short : state.teams[match.awayId]?.short})</span>
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="Quitar evento" onClick={() => setEvents(events.filter((x) => x.id !== e.id))}>
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
          <div className="space-y-2 rounded-xl bg-muted/50 p-3">
            <p className="text-sm font-medium">Agregar gol</p>
            <div className="grid grid-cols-2 gap-1">
              {(["local", "visita"] as const).map((s) => (
                <Button key={s} size="sm" variant={side === s ? "default" : "outline"} onClick={() => (setSide(s), setPlayerId(""))}>
                  {state.teams[s === "local" ? match.homeId : match.awayId]?.name}
                </Button>
              ))}
            </div>
            <Select items={options} value={playerId} onValueChange={(v) => v && setPlayerId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Goleador" />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" className="w-full" disabled={!playerId} onClick={() => setEvents([...events, { id: uid("e"), minute: 0, type: "gol", side, playerId }])}>
              <PlusIcon /> Agregar gol
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-reason">Motivo</Label>
            <Textarea id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. El árbitro anotó mal el dorsal del goleador." />
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={reason.trim().length < 5}
            onClick={() => {
              dispatch({ type: "correctMatch", matchId: match.id, events, reason: reason.trim(), at: stamp(), who: whoName(state) })
              setOpen(false)
              setReason("")
              toast.success("Resultado corregido. Tabla y goleo recalculados.")
            }}
          >
            Guardar corrección
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

const tabs = [
  { id: "eventos", label: "Eventos" },
  { id: "alineaciones", label: "Alineaciones" },
  { id: "cedula", label: "Cédula" },
]

export function MatchScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { state, dispatch } = useProto()
  const now = useNow(1000)
  const match = state.matches.find((m) => m.id === id)
  if (!match) return <NotFound what="este partido" href="/inicio" label="Ir al inicio" />
  const league = leagueOf(state, match.leagueId)!
  const tab = search.get("tab") ?? "eventos"
  const { clock, period } = clockLabel(match, league, now)
  const started = !["programado", "reprogramado"].includes(match.status)
  const finished = match.status === "finalizado" || match.status === "validado"
  const timeline = toTimeline(state, match)
  const sides = reportSides(state, match)
  const allowed = canReferee(state, match)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/ligas/${league.id}?tab=jornadas`} className="text-sm text-muted-foreground hover:text-foreground">
          ← {league.name}, {match.phase === "regular" ? `jornada ${match.round}` : PHASE_NAMES[match.phase]}
        </Link>
        <div className="flex flex-wrap gap-2">
          {state.role === "admin" && !finished && <RescheduleSheet match={match} league={league} />}
          {state.role === "admin" && match.status === "validado" && <CorrectSheet match={match} />}
          {allowed && match.status !== "validado" && (
            <Button render={<Link href={`/partidos/${match.id}/arbitro`} />} nativeButton={false}>
              <GavelIcon /> {started ? "Continuar registro" : "Registrar partido"}
            </Button>
          )}
        </div>
      </div>

      <Scoreboard
        home={state.teams[match.homeId]!}
        away={state.teams[match.awayId]!}
        homeGoals={match.homeGoals}
        awayGoals={match.awayGoals}
        status={match.status}
        clock={started ? clock : match.time}
        period={started ? period : formatDate(match.date, { weekday: "short", day: "numeric", month: "short" })}
        league={`${league.name}, ${match.phase === "regular" ? `jornada ${match.round}` : PHASE_NAMES[match.phase]}`}
        field={`${match.field}. Árbitro: ${refName(state, match)}`}
      />

      <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/partidos/${match.id}?tab=${t}`, { scroll: false })} />

      {tab === "eventos" && (
        <div className="mx-auto max-w-2xl rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          {timeline.length ? (
            <MatchTimeline events={timeline} />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">{started ? "Aún no hay goles ni tarjetas." : `El partido empieza ${formatDate(match.date).toLowerCase()} a las ${match.time}.`}</p>
          )}
        </div>
      )}

      {tab === "alineaciones" && (
        <div className="grid gap-6 sm:grid-cols-2">
          {(["home", "away"] as const).map((side) => {
            const l = lineupFor(state, match, league, side)
            return (
              <div key={side} className="space-y-2">
                <Link href={`/equipos/${l.team.id}`} className="font-display text-2xl font-extrabold hover:text-brand">
                  {l.team.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {match.checkIn[side].length ? `${match.checkIn[side].length} presentes en el pase de lista` : "Alineación probable"}. {l.formation.split(" ")[1]}.
                </p>
                <LineupPitch formation={l.formation} players={l.players} className="max-w-sm" />
              </div>
            )
          })}
        </div>
      )}

      {tab === "cedula" &&
        (finished ? (
          <MatchReport
            league={league.name}
            round={`jornada ${match.round}`}
            date={formatDate(match.date, { day: "numeric", month: "long" })}
            field={match.field}
            referee={refName(state, match)}
            home={sides.home}
            away={sides.away}
            notes={match.notes}
            signed={match.signed}
            readOnly={!allowed}
            onSign={() => {
              dispatch({ type: "sign", matchId: match.id, notes: match.notes ?? "", at: stamp(), who: whoName(state) })
              toast.success("Cédula firmada. La tabla ya se actualizó.", { action: { label: "Ver tabla", onClick: () => router.push(`/ligas/${league.id}?tab=tabla`) } })
            }}
          />
        ) : (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">La cédula se genera cuando el árbitro termina el partido.</p>
        ))}
    </div>
  )
}
