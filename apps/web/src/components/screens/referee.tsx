"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { CheckCircle2Icon, FlagIcon, PauseIcon, PlayIcon, RepeatIcon, Undo2Icon, ZapIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Crest } from "@/components/sport/brand/crest"
import { CardIcon } from "@/components/sport/matches/card-icon"
import { MatchReport } from "@/components/sport/matches/match-report"
import { MatchTimeline } from "@/components/sport/matches/match-timeline"
import { CheckInList } from "@/components/sport/referee/check-in-list"
import { QuickResultForm } from "@/components/sport/referee/quick-result-form"
import { uid } from "@/lib/proto/seed"
import { clockLabel, formatDate, leagueOf, liveMinute, refName, rosterOf, toTimeline, whoName } from "@/lib/proto/selectors"
import { stamp, useNow, useProto } from "@/lib/proto/store"
import type { EventRec, EventType, MatchRec } from "@/lib/proto/types"
import { canReferee, reportSides } from "./match"
import { NotFound, RequireAuth } from "./shell"

const minPlayersBy: Record<string, number> = { "5v5": 4, "6v6": 4, "7v7": 5, "9v9": 6, "11v11": 7 }

const steps = ["Pase de lista", "Partido", "Cédula"]

function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label="Pasos del registro">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span
            aria-current={i === current ? "step" : undefined}
            className={cn(
              "font-display flex size-7 items-center justify-center rounded-full text-base font-bold",
              i < current ? "bg-emerald-600 text-white" : i === current ? "bg-brand text-brand-contrast" : "bg-muted text-muted-foreground",
            )}
          >
            {i < current ? "✓" : i + 1}
          </span>
          <span className={cn(i === current ? "font-semibold" : "text-muted-foreground", "hidden sm:inline")}>{s}</span>
          {i < steps.length - 1 && <span className="h-px w-6 bg-border sm:w-10" />}
        </li>
      ))}
    </ol>
  )
}

type Pending = { type: EventType; side: "local" | "visita" }

const eventButtons: { type: EventType; label: string }[] = [
  { type: "amarilla", label: "Amarilla" },
  { type: "roja", label: "Roja" },
  { type: "cambio", label: "Cambio" },
  { type: "penal", label: "Penal" },
  { type: "autogol", label: "Autogol" },
]

const eventLabel: Record<EventType, string> = { gol: "Gol", penal: "Gol de penal", autogol: "Autogol", amarilla: "Amarilla", roja: "Roja", cambio: "Cambio" }

function LiveConsole({ match }: { match: MatchRec }) {
  const { state, dispatch } = useProto()
  const now = useNow(1000)
  const league = leagueOf(state, match.leagueId)!
  const [pending, setPending] = useState<Pending | null>(null)
  const { clock, period } = clockLabel(match, league, now)
  const home = state.teams[match.homeId]!
  const away = state.teams[match.awayId]!
  const running = match.period === "1T" || match.period === "2T"

  const playersFor = (side: "local" | "visita") => {
    const ids = side === "local" ? match.checkIn.home : match.checkIn.away
    const team = side === "local" ? home : away
    return (ids.length ? ids : team.playerIds).map((id) => state.players[id]!).sort((a, b) => a.number - b.number)
  }

  function register(playerId: string) {
    if (!pending) return
    const ev: EventRec = { id: uid("e"), minute: liveMinute(match, league, stamp()), type: pending.type, side: pending.side, playerId }
    dispatch({ type: "addEvent", matchId: match.id, event: ev })
    setPending(null)
    toast.success(`${eventLabel[ev.type]}: ${state.players[playerId]?.name}, minuto ${ev.minute}`)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
        {/* Marcador y reloj */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="flex flex-col items-center gap-1">
            <Crest initials={home.short} primary={home.primary} secondary={home.secondary} className="size-12" />
            <span className="font-display text-lg leading-none font-bold">{home.name}</span>
          </div>
          <div>
            <p className="font-display text-6xl leading-none font-black tabular-nums">
              {match.homeGoals}
              <span className="text-muted-foreground/40">-</span>
              {match.awayGoals}
            </p>
            <p className="mt-1 inline-flex items-center gap-2 rounded-md bg-foreground px-2 py-0.5 text-background">
              <span className="font-display text-xl font-bold tabular-nums">{clock}</span>
              <span className="text-xs">{period}</span>
            </p>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Crest initials={away.short} primary={away.primary} secondary={away.secondary} className="size-12" />
            <span className="font-display text-lg leading-none font-bold">{away.name}</span>
          </div>
        </div>

        {/* Control del tiempo */}
        <div className="flex flex-wrap justify-center gap-2">
          {match.period === "1T" && (
            <Button variant="outline" onClick={() => dispatch({ type: "halftime", matchId: match.id })}>
              <PauseIcon /> Medio tiempo
            </Button>
          )}
          {match.period === "MT" && (
            <Button onClick={() => dispatch({ type: "startPeriod", matchId: match.id, period: "2T", at: stamp() })}>
              <PlayIcon /> Iniciar 2.º tiempo
            </Button>
          )}
          {match.period === "2T" && (
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive" />}>
                <FlagIcon /> Terminar partido
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Terminar el partido {match.homeGoals}-{match.awayGoals}?</AlertDialogTitle>
                  <AlertDialogDescription>Después ya no podrás registrar eventos. Pasarás a revisar y firmar la cédula.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Seguir jugando</AlertDialogCancel>
                  <AlertDialogAction onClick={() => dispatch({ type: "finish", matchId: match.id })}>Terminar partido</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {/* Registro en 2 toques */}
        {!pending ? (
          <div className={cn("grid grid-cols-2 gap-3", !running && "pointer-events-none opacity-50")} aria-disabled={!running}>
            {(["local", "visita"] as const).map((side) => (
              <div key={side} className="space-y-2">
                <Button className="h-16 w-full text-lg" onClick={() => setPending({ type: "gol", side })}>
                  ⚽ Gol {side === "local" ? home.short : away.short}
                </Button>
                <div className="grid grid-cols-3 gap-1.5">
                  {eventButtons.map((b) => (
                    <Button key={b.type} variant="outline" className="h-11 px-1 text-xs" onClick={() => setPending({ type: b.type, side })}>
                      {b.type === "amarilla" || b.type === "roja" ? <CardIcon color={b.type} /> : b.type === "cambio" ? <RepeatIcon /> : null}
                      {b.label}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-center">
              <strong>{eventLabel[pending.type]}</strong> de {pending.side === "local" ? home.name : away.name}. Toca al jugador.
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {playersFor(pending.side).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => register(p.id)}
                  className="flex h-16 flex-col items-center justify-center rounded-xl bg-muted outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="font-display text-2xl leading-none font-black tabular-nums">{p.number}</span>
                  <span className="max-w-full truncate px-1 text-[10px] text-muted-foreground">{p.name.split(" ").slice(-1)[0]}</span>
                </button>
              ))}
            </div>
            <Button variant="ghost" className="w-full" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          </div>
        )}

        {!running && match.period !== "FIN" && <p className="text-center text-sm text-muted-foreground">Inicia el tiempo para registrar eventos.</p>}

        <div className="flex items-center justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">{match.events.length} eventos</span>
          <Button variant="outline" size="sm" disabled={!match.events.length} onClick={() => dispatch({ type: "undoEvent", matchId: match.id })}>
            <Undo2Icon /> Deshacer último
          </Button>
        </div>
      </section>

      <aside className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <h3 className="font-display mb-3 text-xl font-bold">Eventos</h3>
        {match.events.length ? <MatchTimeline events={toTimeline(state, match)} /> : <p className="text-sm text-muted-foreground">Aún no hay eventos.</p>}
      </aside>
    </div>
  )
}

export function RefereeScreen() {
  return (
    <RequireAuth roles={["admin", "arbitro"]}>
      <RefereeConsole />
    </RequireAuth>
  )
}

function RefereeConsole() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { state, dispatch } = useProto()
  const [mode, setMode] = useState<"vivo" | "rapida">("vivo")
  const [notes, setNotes] = useState("")
  const match = state.matches.find((m) => m.id === id)
  if (!match) return <NotFound what="este partido" href="/inicio" label="Ir al inicio" />
  const league = leagueOf(state, match.leagueId)!
  const home = state.teams[match.homeId]!
  const away = state.teams[match.awayId]!

  if (!canReferee(state, match)) {
    return (
      <div className="space-y-3 py-16 text-center">
        <h1 className="font-display text-4xl font-black">Solo el árbitro asignado registra este partido</h1>
        <p className="text-muted-foreground">Árbitro asignado: {refName(state, match)}.</p>
        <Button render={<Link href={`/partidos/${match.id}`} />} nativeButton={false}>
          Ver partido
        </Button>
      </div>
    )
  }

  const step = match.status === "validado" ? 3 : match.status === "finalizado" ? 2 : match.status === "programado" || match.status === "reprogramado" ? 0 : 1
  const minPlayers = minPlayersBy[league.modality] ?? 5
  const homeRoster = rosterOf(state, home.id)
  const awayRoster = rosterOf(state, away.id)
  const ready = match.checkIn.home.length >= minPlayers && match.checkIn.away.length >= minPlayers

  function saveQuick(r: import("@/components/sport/referee/quick-result-form").QuickResult) {
    const byNumber = (side: "home" | "away", n: number) => (side === "home" ? home : away).playerIds.find((pid) => state.players[pid]?.number === n)
    const events: EventRec[] = []
    for (const side of ["home", "away"] as const) {
      const s = side === "home" ? "local" : "visita"
      r.scorers[side].forEach((n) => {
        const pid = byNumber(side, n)
        if (pid) events.push({ id: uid("e"), minute: 0, type: "gol", side: s, playerId: pid })
      })
      // Goles sin goleador asignado: se registran al capitán para no perder el marcador
      for (let i = r.scorers[side].length; i < r.goals[side]; i++) {
        const team = side === "home" ? home : away
        events.push({ id: uid("e"), minute: 0, type: "gol", side: s, playerId: team.captainId ?? team.playerIds[0]! })
      }
    }
    r.cards.forEach((c) => {
      const pid = byNumber(c.side, c.number)
      if (pid) events.push({ id: uid("e"), minute: 0, type: c.color, side: c.side === "home" ? "local" : "visita", playerId: pid })
    })
    dispatch({ type: "quickResult", matchId: match!.id, events })
    setNotes(r.notes)
    toast.success("Resultado capturado. Revisa y firma la cédula.")
  }

  const sides = reportSides(state, match)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/partidos/${match.id}`} className="text-sm text-muted-foreground hover:text-foreground">
            ← Ver partido
          </Link>
          <h1 className="font-display text-3xl leading-none font-black sm:text-4xl">
            {home.name} vs {away.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {league.name}, jornada {match.round}. {formatDate(match.date)}, {match.time}, {match.field}.
          </p>
        </div>
        <Stepper current={Math.min(step, 2)} />
      </div>

      {step < 2 && (
        <div className="inline-flex rounded-lg bg-muted p-1 text-sm" role="tablist" aria-label="Modo de registro">
          <button type="button" role="tab" aria-selected={mode === "vivo"} onClick={() => setMode("vivo")} className={cn("rounded-md px-3 py-1.5", mode === "vivo" && "bg-background font-semibold shadow-sm")}>
            Registro en vivo
          </button>
          <button type="button" role="tab" aria-selected={mode === "rapida"} onClick={() => setMode("rapida")} className={cn("flex items-center gap-1 rounded-md px-3 py-1.5", mode === "rapida" && "bg-background font-semibold shadow-sm")}>
            <ZapIcon className="size-3.5" /> Captura rápida al final
          </button>
        </div>
      )}

      {step < 2 && mode === "rapida" && (
        <QuickResultForm
          home={home}
          away={away}
          homeRoster={homeRoster.filter((p) => p.status !== "suspendido").map((p) => ({ number: p.number, name: p.name }))}
          awayRoster={awayRoster.filter((p) => p.status !== "suspendido").map((p) => ({ number: p.number, name: p.name }))}
          onSave={saveQuick}
        />
      )}

      {step === 0 && mode === "vivo" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <CheckInList title={home.name} players={homeRoster} minPlayers={minPlayers} value={match.checkIn.home} onChange={(ids) => dispatch({ type: "checkIn", matchId: match.id, side: "home", ids })} />
            <CheckInList title={away.name} players={awayRoster} minPlayers={minPlayers} value={match.checkIn.away} onChange={(ids) => dispatch({ type: "checkIn", matchId: match.id, side: "away", ids })} />
          </div>
          <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-lg ring-1 ring-foreground/10 md:bottom-4">
            <p className="text-sm">
              {ready ? "Ambos equipos tienen jugadores suficientes." : `Cada equipo necesita al menos ${minPlayers} jugadores presentes.`}
            </p>
            <Button size="lg" disabled={!ready} onClick={() => dispatch({ type: "startPeriod", matchId: match.id, period: "1T", at: stamp() })}>
              <PlayIcon /> Iniciar partido
            </Button>
          </div>
        </div>
      )}

      {step === 1 && mode === "vivo" && <LiveConsole match={match} />}

      {step >= 2 && (
        <div className="space-y-4">
          {step === 2 && (
            <div className="space-y-2">
              <label htmlFor="notes" className="text-sm font-medium">
                Observaciones para la cédula
              </label>
              <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Incidencias, lesiones, retrasos. Opcional." />
            </div>
          )}
          <MatchReport
            league={league.name}
            round={`jornada ${match.round}`}
            date={formatDate(match.date, { day: "numeric", month: "long" })}
            field={match.field}
            referee={refName(state, match)}
            home={sides.home}
            away={sides.away}
            notes={step === 3 ? match.notes : notes || undefined}
            signed={match.signed}
            onSign={() => {
              dispatch({ type: "sign", matchId: match.id, notes, at: stamp(), who: whoName(state) })
              toast.success("Cédula firmada. Tabla, goleo y suspensiones actualizados.")
            }}
          />
          {step === 3 && (
            <div className="flex flex-col items-center gap-4 rounded-2xl bg-emerald-600/10 p-6 text-center">
              <CheckCircle2Icon className="size-10 text-emerald-600" />
              <div>
                <p className="font-display text-3xl font-black">Partido cerrado</p>
                <p className="text-sm text-muted-foreground">El resultado ya cuenta en la tabla y los jugadores recibieron el aviso.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button render={<Link href={`/ligas/${league.id}?tab=tabla`} />} nativeButton={false}>
                  Ver tabla actualizada
                </Button>
                <Button variant="outline" onClick={() => router.push("/inicio")}>
                  Volver a mis partidos
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
