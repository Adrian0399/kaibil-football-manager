"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { CheckCircle2Icon, FlagIcon, PauseIcon, PlayIcon, RepeatIcon, Undo2Icon, UserXIcon, ZapIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Crest } from "@/components/sport/brand/crest"
import { CardIcon } from "@/components/sport/matches/card-icon"
import { MatchReport } from "@/components/sport/matches/match-report"
import { MatchTimeline } from "@/components/sport/matches/match-timeline"
import { CheckInList } from "@/components/sport/referee/check-in-list"
import { QuickResultForm, type QuickResult } from "@/components/sport/referee/quick-result-form"
import { api } from "@/lib/api/client"
import { useAct, useApi } from "@/lib/api/hooks"
import type { Eligible, MatchDetail, Season } from "@/lib/api/types"
import { clockLabel, formatDate, liveMinute, useNow } from "./common"
import { reportSides, timelineOf } from "./match"
import { NotFound, Query, RequireAuth } from "./shell"

const steps = ["Pase de lista", "Partido", "Cédula"]

function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label="Pasos del registro">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span aria-current={i === current ? "step" : undefined} className={cn("font-display flex size-7 items-center justify-center rounded-full text-base font-bold", i < current ? "bg-emerald-600 text-white" : i === current ? "bg-brand text-brand-contrast" : "bg-muted text-muted-foreground")}>
            {i < current ? "✓" : i + 1}
          </span>
          <span className={cn(i === current ? "font-semibold" : "text-muted-foreground", "hidden sm:inline")}>{s}</span>
          {i < steps.length - 1 && <span className="h-px w-6 bg-border sm:w-10" />}
        </li>
      ))}
    </ol>
  )
}

type Pending = { type: string; team: string }
const eventButtons = [
  { type: "amarilla", label: "Amarilla" },
  { type: "roja", label: "Roja" },
  { type: "cambio", label: "Cambio" },
  { type: "penal", label: "Penal" },
  { type: "autogol", label: "Autogol" },
]
const eventLabel: Record<string, string> = { gol: "Gol", penal: "Gol de penal", autogol: "Autogol", amarilla: "Amarilla", roja: "Roja", azul: "Azul", cambio: "Cambio" }

const toRoster = (list: Eligible[]) =>
  list.map((p) => ({ id: p.playerId, name: p.name, number: p.number, position: "MED" as const, status: p.eligible ? ("activo" as const) : p.reason === "Registro sin validar" ? ("pendiente" as const) : ("suspendido" as const), goals: 0, yellow: 0, red: 0 }))

function LiveConsole({ m, season, blue }: { m: MatchDetail; season: Season; blue: boolean }) {
  const act = useAct()
  const now = useNow(1000)
  const [pending, setPending] = useState<Pending | null>(null)
  // Mientras se guarda un evento no se puede deshacer: así nunca se anula el anterior por un toque rápido
  const [saving, setSaving] = useState(false)
  const { clock, period } = clockLabel(m.period, m.periodStartedAt, m.halfMinutes, now)
  const running = m.period === "1T" || m.period === "2T"
  const team = (id: string) => season.teams.find((t) => t.id === id)!
  const present = (id: string) => m.lineups.filter((l) => l.seasonTeamId === id && l.checkedIn).sort((a, b) => a.number - b.number)
  const inv = [["match", m.id]]
  const buttons = blue ? [...eventButtons, { type: "azul", label: "Azul" }] : eventButtons

  const register = async (playerId: string) => {
    if (!pending) return
    const minute = liveMinute(m.period, m.periodStartedAt, m.halfMinutes, now)
    const type = pending.type
    setPending(null)
    setSaving(true)
    // syncId evita duplicados si la señal falla y el árbitro vuelve a tocar
    const ok = await act(() => api(`/matches/${m.id}/events`, { body: { type, minute, seasonTeamId: pending.team, playerId, syncId: crypto.randomUUID() } }), { invalidate: inv })
    setSaving(false)
    if (ok) toast.success(`${eventLabel[type]} al minuto ${minute}`)
  }
  const undo = async () => {
    setSaving(true)
    const r = await act(() => api<{ event: { type: string } }>(`/matches/${m.id}/events/undo`, { method: "POST" }), { invalidate: inv })
    setSaving(false)
    if (r) toast.success(`${eventLabel[r.event.type] ?? "Evento"} anulado`)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
      <section className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          {[m.homeId, m.awayId].map((id, i) => {
            const t = team(id)
            const node = (
              <div key={id} className="flex flex-col items-center gap-1">
                <Crest initials={t.short} primary={t.primaryColor} secondary={t.secondaryColor} className="size-12" />
                <span className="font-display text-lg leading-none font-bold">{t.name}</span>
              </div>
            )
            return i === 0 ? (
              <div key={id} className="contents">
                {node}
                <div>
                  <p className="font-display text-6xl leading-none font-black tabular-nums">
                    {m.homeGoals}
                    <span className="text-muted-foreground/40">-</span>
                    {m.awayGoals}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-2 rounded-md bg-foreground px-2 py-0.5 text-background">
                    <span className="font-display text-xl font-bold tabular-nums">{clock}</span>
                    <span className="text-xs">{period}</span>
                  </p>
                </div>
              </div>
            ) : (
              node
            )
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {m.period === "1T" && (
            <Button variant="outline" onClick={() => act(() => api(`/matches/${m.id}/halftime`, { method: "POST" }), { invalidate: inv })}>
              <PauseIcon /> Medio tiempo
            </Button>
          )}
          {m.period === "MT" && (
            <Button onClick={() => act(() => api(`/matches/${m.id}/start`, { body: { period: "2T" } }), { invalidate: inv })}>
              <PlayIcon /> Iniciar 2.º tiempo
            </Button>
          )}
          {m.period === "2T" && (
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive" />}>
                <FlagIcon /> Terminar partido
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    ¿Terminar el partido {m.homeGoals}-{m.awayGoals}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>Después ya no podrás registrar eventos en vivo. Pasarás a revisar y firmar la cédula.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Seguir jugando</AlertDialogCancel>
                  <AlertDialogAction onClick={() => act(() => api(`/matches/${m.id}/finish`, { method: "POST" }), { invalidate: inv })}>Terminar partido</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {!pending ? (
          <div className={cn("grid grid-cols-2 gap-3", !running && "pointer-events-none opacity-50")} aria-disabled={!running}>
            {[m.homeId, m.awayId].map((id) => (
              <div key={id} className="space-y-2">
                <Button className="h-16 w-full text-lg" onClick={() => setPending({ type: "gol", team: id })}>
                  ⚽ Gol {team(id).short}
                </Button>
                <div className="grid grid-cols-3 gap-1.5">
                  {buttons.map((b) => (
                    <Button key={b.type} variant="outline" className="h-11 px-1 text-xs" onClick={() => setPending({ type: b.type, team: id })}>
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
              <strong>{eventLabel[pending.type]}</strong> de {team(pending.team).name}. Toca al jugador.
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {present(pending.team).map((p) => (
                <button key={p.playerId} type="button" onClick={() => register(p.playerId)} className="flex h-16 flex-col items-center justify-center rounded-xl bg-muted outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50">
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
        {!running && <p className="text-center text-sm text-muted-foreground">Inicia el tiempo para registrar eventos.</p>}
        <div className="flex items-center justify-between border-t pt-3">
          <span className="text-sm text-muted-foreground">{m.events.length} eventos</span>
          <Button variant="outline" size="sm" disabled={!m.events.length || saving} onClick={undo}>
            <Undo2Icon /> Deshacer último
          </Button>
        </div>
      </section>
      <aside className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <h3 className="font-display mb-3 text-xl font-bold">Eventos</h3>
        {m.events.length ? <MatchTimeline events={timelineOf(m)} /> : <p className="text-sm text-muted-foreground">Aún no hay eventos.</p>}
      </aside>
    </div>
  )
}

function Console() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const act = useAct()
  const [mode, setMode] = useState<"vivo" | "rapida">("vivo")
  const [notes, setNotes] = useState("")
  const [pens, setPens] = useState({ home: "", away: "" })
  const [present, setPresent] = useState<Record<string, string[]>>({})
  const q = useApi<MatchDetail>(["match", id], `/matches/${id}`)
  const season = useApi<Season>(["season", q.data?.seasonId], q.data ? `/seasons/${q.data.seasonId}` : null)

  return (
    <Query q={q} notFound={<NotFound what="este partido" href="/inicio" label="Ir al inicio" />}>
      {(m) => {
        const s = season.data
        if (!s) return null
        if (!m.canCapture) {
          return (
            <div className="space-y-3 py-16 text-center">
              <h1 className="font-display text-4xl font-black">Solo el árbitro asignado registra este partido</h1>
              <Button render={<Link href={`/partidos/${m.id}`} />} nativeButton={false}>
                Ver partido
              </Button>
            </div>
          )
        }
        const inv = [["match", m.id]]
        const team = (tid: string) => s.teams.find((t) => t.id === tid)!
        const toUi = (tid: string) => ({ id: tid, name: team(tid).name, short: team(tid).short, primary: team(tid).primaryColor, secondary: team(tid).secondaryColor })
        const step = m.signedAt ? 3 : m.status === "finalizado" ? 2 : m.status === "programado" || m.status === "reprogramado" ? 0 : 1
        const min = s.config.match.minPlayers
        const eligible = m.eligible ?? { home: [], away: [] }
        const checked = (tid: string) => present[tid] ?? m.lineups.filter((l) => l.seasonTeamId === tid && l.checkedIn).map((l) => l.playerId)
        const ready = checked(m.homeId).length >= min && checked(m.awayId).length >= min
        const draw = m.homeGoals === m.awayGoals
        const usesPens = m.phase === "regular" ? !!s.config.points.shootoutBonus : s.config.playoffs.drawTiebreak !== "posicion_tabla"

        const saveCheckIn = async () => {
          for (const tid of [m.homeId, m.awayId]) {
            const ok = await act(() => api(`/matches/${m.id}/checkin`, { body: { seasonTeamId: tid, playerIds: checked(tid) } }))
            if (ok === undefined) return false
          }
          return true
        }

        const saveQuick = async (r: QuickResult) => {
          // El pase de lista también cuenta en captura rápida: es la asistencia para la liguilla
          if (step === 0) {
            if (!ready) return toast.error(`Pasa lista primero: cada equipo necesita al menos ${min} presentes`)
            if (!(await saveCheckIn())) return
          }
          const byNumber = (side: "home" | "away", n: number) => eligible[side].find((p) => p.number === n)?.playerId
          if (r.scorers.home.length !== r.goals.home || r.scorers.away.length !== r.goals.away) return toast.error("Asigna un goleador a cada gol")
          const events = [
            ...(["home", "away"] as const).flatMap((side) => r.scorers[side].map((n) => ({ type: "gol", seasonTeamId: side === "home" ? m.homeId : m.awayId, playerId: byNumber(side, n), syncId: crypto.randomUUID() }))),
            ...r.cards.map((c) => ({ type: c.color, seasonTeamId: c.side === "home" ? m.homeId : m.awayId, playerId: byNumber(c.side, c.number), syncId: crypto.randomUUID() })),
          ]
          setNotes(r.notes)
          await act(() => api(`/matches/${m.id}/quick-result`, { body: { events } }), { success: "Resultado capturado. Revisa y firma la cédula.", invalidate: inv })
        }

        const checkInGrid = (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[
              ["home", m.homeId],
              ["away", m.awayId],
            ].map(([side, tid]) => (
              <CheckInList key={tid} title={team(tid!).name} players={toRoster(eligible[side as "home" | "away"])} minPlayers={min} value={checked(tid!)} onChange={(ids) => setPresent({ ...present, [tid!]: ids })} />
            ))}
          </div>
        )

        const sides = reportSides(m, s)
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href={`/partidos/${m.id}`} className="text-sm text-muted-foreground hover:text-foreground">
                  ← Ver partido
                </Link>
                <h1 className="font-display text-3xl leading-none font-black sm:text-4xl">
                  {m.home.name} vs {m.away.name}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {s.league.name}, {m.phase === "regular" ? `jornada ${m.round}` : "liguilla"}. {formatDate(m.date)}, {m.time}, {m.field}.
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

            {step === 0 && mode === "rapida" && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Pase de lista: quién se presentó. Cuenta como asistencia para la liguilla.</p>
                {checkInGrid}
              </div>
            )}

            {step < 2 && mode === "rapida" && (
              <QuickResultForm
                home={toUi(m.homeId)}
                away={toUi(m.awayId)}
                homeRoster={eligible.home.filter((p) => p.eligible).map((p) => ({ number: p.number, name: p.name }))}
                awayRoster={eligible.away.filter((p) => p.eligible).map((p) => ({ number: p.number, name: p.name }))}
                onSave={saveQuick}
              />
            )}

            {step === 0 && mode === "vivo" && (
              <div className="space-y-4">
                {checkInGrid}
                <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-lg ring-1 ring-foreground/10 md:bottom-4">
                  <p className="text-sm">{ready ? "Ambos equipos tienen jugadores suficientes." : `Cada equipo necesita al menos ${min} presentes.`}</p>
                  <div className="flex flex-wrap gap-2">
                    {[m.homeId, m.awayId].map((tid) => (
                      <AlertDialog key={tid}>
                        <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
                          <UserXIcon /> No llegó {team(tid).short}
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿{team(tid).name} no se presentó?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Se registra como no presentación: {s.config.forfeit.goalsFor}-{s.config.forfeit.goalsAgainst} para el rival{s.config.forfeit.pointsDeduction ? ` y −${s.config.forfeit.pointsDeduction} puntos` : ""}.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => act(() => api(`/matches/${m.id}/forfeit`, { body: { absentSeasonTeamId: tid, reason: `No se presentó dentro de los ${s.config.match.waitMinutes} minutos de tolerancia` } }), { success: "No presentación registrada", invalidate: inv })}>Registrar</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    ))}
                    <Button variant="outline" onClick={async () => (await saveCheckIn()) && toast.success("Pase de lista guardado")}>
                      Guardar lista
                    </Button>
                    <Button size="lg" disabled={!ready} onClick={async () => (await saveCheckIn()) && (await act(() => api(`/matches/${m.id}/start`, { body: { period: "1T" } }), { invalidate: inv }))}>
                      <PlayIcon /> Iniciar partido
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {step === 1 && mode === "vivo" && <LiveConsole m={m} season={s} blue={s.config.discipline.blueCard.enabled} />}

            {step >= 2 && (
              <div className="space-y-4">
                {step === 2 && draw && usesPens && (
                  <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                    <p className="w-full text-sm font-semibold">Empate: registra la tanda de {m.phase === "regular" ? "penales (punto extra)" : s.config.playoffs.drawTiebreak === "shootout" ? "shootouts" : "penales"}</p>
                    <Input type="number" min={0} className="w-20" aria-label={`Penales ${m.home.name}`} value={pens.home} onChange={(e) => setPens({ ...pens, home: e.target.value })} />
                    <span className="pb-2">-</span>
                    <Input type="number" min={0} className="w-20" aria-label={`Penales ${m.away.name}`} value={pens.away} onChange={(e) => setPens({ ...pens, away: e.target.value })} />
                    <Button variant="outline" disabled={pens.home === "" || pens.away === ""} onClick={() => act(() => api(`/matches/${m.id}/penalties`, { body: { homePens: Number(pens.home), awayPens: Number(pens.away) } }), { success: "Penales guardados", invalidate: inv })}>
                      Guardar penales
                    </Button>
                    {m.homePens !== null && (
                      <span className="text-sm text-muted-foreground">
                        Registrado: {m.homePens}-{m.awayPens}
                      </span>
                    )}
                  </div>
                )}
                {step === 2 && (
                  <div className="space-y-2">
                    <label htmlFor="notes" className="text-sm font-medium">
                      Observaciones para la cédula
                    </label>
                    <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Incidencias, lesiones, retrasos. Opcional." />
                  </div>
                )}
                <MatchReport
                  league={s.league.name}
                  round={m.phase === "regular" ? `jornada ${m.round}` : "liguilla"}
                  date={formatDate(m.date, { day: "numeric", month: "long" })}
                  field={m.field ?? ""}
                  referee={m.referees.find((r) => r.role === "central")?.name ?? ""}
                  home={sides.home}
                  away={sides.away}
                  notes={step === 3 ? (m.notes ?? undefined) : notes || undefined}
                  signed={!!m.signedAt}
                  onSign={() => act(() => api(`/matches/${m.id}/sign`, { body: notes ? { notes } : {} }), { success: "Cédula firmada. Tabla, goleo y suspensiones actualizados.", invalidate: [["match"], ["standings"], ["stats"], ["rounds"], ["matches"]] })}
                />
                {step === 3 && (
                  <div className="flex flex-col items-center gap-4 rounded-2xl bg-emerald-600/10 p-6 text-center">
                    <CheckCircle2Icon className="size-10 text-emerald-600" />
                    <p className="font-display text-3xl font-black">Partido cerrado</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button render={<Link href={`/ligas/${s.leagueId}?tab=tabla`} />} nativeButton={false}>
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
      }}
    </Query>
  )
}

export function RefereeScreen() {
  return (
    <RequireAuth roles={["admin", "arbitro", "asistente"]}>
      <Console />
    </RequireAuth>
  )
}
