"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { BanIcon, CalendarClockIcon, GavelIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { MatchReport } from "@/components/sport/matches/match-report"
import { MatchTimeline } from "@/components/sport/matches/match-timeline"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { LineupPitch } from "@/components/sport/teams/lineup-pitch"
import { api } from "@/lib/api/client"
import { isClosed, isLive, uiStatus, useAct, useApi, useSession } from "@/lib/api/hooks"
import type { MatchDetail, Page, Season, UserRow, Venue } from "@/lib/api/types"
import { clockLabel, formatDate, UrlTabs, useNow } from "./common"
import { NotFound, Query } from "./shell"

const short = (n: string | null | undefined) => {
  if (!n) return ""
  const p = n.split(" ")
  return p.length > 1 ? `${p[0]![0]}. ${p.slice(1).join(" ")}` : n
}

/** Cédula a partir de los eventos (lo que muestra MatchReport). */
export function reportSides(m: MatchDetail, season: Season) {
  const team = (id: string) => {
    const t = season.teams.find((x) => x.id === id)!
    return { id: t.id, name: t.name, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor }
  }
  const side = (id: string, goals: number) => {
    const evs = m.events.filter((e) => e.seasonTeamId === id)
    const count = new Map<string, number>()
    for (const e of evs.filter((e) => e.type === "gol" || e.type === "penal")) count.set(e.player ?? "", (count.get(e.player ?? "") ?? 0) + 1)
    return {
      team: team(id),
      goals,
      scorers: [...count].map(([p, n]) => `${short(p)}${n > 1 ? ` (${n})` : ""}`),
      yellow: evs.filter((e) => e.type === "amarilla").map((e) => short(e.player)),
      red: evs.filter((e) => e.type === "roja").map((e) => short(e.player)),
      signed: !!m.signedAt,
    }
  }
  return { home: side(m.homeId, m.homeGoals), away: side(m.awayId, m.awayGoals) }
}

export function timelineOf(m: MatchDetail) {
  return [...m.events]
    .filter((e) => e.type !== "mvp" && e.type !== "azul")
    .sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999))
    .map((e) => ({ minute: e.minute ?? null, type: e.type as "gol", side: e.seasonTeamId === m.homeId ? ("local" as const) : ("visita" as const), player: short(e.player), related: undefined }))
}

// ---------------------------------------------------------------- programar (admin)

function RescheduleSheet({ match, season }: { match: MatchDetail; season: Season }) {
  const act = useAct()
  const [open, setOpen] = useState(false)
  const venues = useApi<Venue[]>(["venues"], open ? "/venues" : null)
  const refs = useApi<Page<UserRow>>(["users", "arbitro"], open ? "/users?role=arbitro" : null)
  const [date, setDate] = useState(match.date ?? "")
  const [time, setTime] = useState(match.time ?? "")
  const [fieldId, setFieldId] = useState(match.fieldId ?? "")
  const [refereeId, setRefereeId] = useState(match.referees.find((r) => r.role === "central")?.userId ?? "")
  const [reason, setReason] = useState("")
  const [warnings, setWarnings] = useState<string[]>([])
  const published = season.status !== "calendario_borrador"
  const fields = (venues.data ?? []).flatMap((v) => v.fields.filter((f) => f.active && f.modalities.includes(season.league.modality)).map((f) => ({ value: f.id, label: `${f.name} · ${v.name}` })))
  const refOptions = [{ value: "", label: "Sin árbitro" }, ...(refs.data?.items ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))]

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" />}>
        <CalendarClockIcon /> {match.date ? "Reprogramar o asignar árbitro" : "Programar"}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Fecha, cancha y árbitro</SheetTitle>
          <SheetDescription>{published ? "Los equipos, el árbitro y los jugadores reciben un aviso con el cambio." : "El calendario está en borrador: nadie recibe aviso todavía."}</SheetDescription>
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
            <Select items={fields} value={fieldId} onValueChange={(v) => v && setFieldId(v)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={match.field ?? "Elige una cancha"} />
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
            <Select items={refOptions} value={refereeId} onValueChange={(v) => setRefereeId(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {refOptions.map((r) => (
                  <SelectItem key={r.value || "none"} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {published && (
            <div className="space-y-1.5">
              <Label htmlFor="r-reason">Motivo</Label>
              <Input id="r-reason" placeholder="Ej. Lluvia" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
          {warnings.map((w) => (
            <p key={w} className="rounded-lg bg-amber-500/10 p-2.5 text-sm text-amber-800 dark:text-amber-300">
              {w}
            </p>
          ))}
        </div>
        <SheetFooter>
          <Button
            disabled={!date || !time || !fieldId || (published && reason.trim().length < 3)}
            onClick={async () => {
              const r = await act(() => api<{ warnings: string[] }>(`/matches/${match.id}/schedule`, { method: "PATCH", body: { date, time, fieldId, refereeId: refereeId || null, ...(published ? { reason } : {}) } }), { success: "Partido programado", invalidate: [["match"], ["rounds"], ["matches"], ["bracket"]] })
              if (r) {
                setWarnings(r.warnings)
                if (!r.warnings.length) setOpen(false)
              }
            }}
          >
            Guardar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

// ---------------------------------------------------------------- corregir resultado (admin)

function CorrectSheet({ match }: { match: MatchDetail }) {
  const act = useAct()
  const [open, setOpen] = useState(false)
  const [events, setEvents] = useState(match.events)
  const [reason, setReason] = useState("")
  const [team, setTeam] = useState(match.homeId)
  const [playerId, setPlayerId] = useState("")
  const roster = useApi<{ playerId: string; name: string; number: number }[]>(["roster", team], open ? `/season-teams/${team}/roster` : null)
  const options = (roster.data ?? []).map((p) => ({ value: p.playerId, label: `${p.number} ${p.name}` }))
  const score = events.reduce(
    (s, e) => {
      const home = e.seasonTeamId === match.homeId
      if (e.type === "gol" || e.type === "penal") return home ? { ...s, h: s.h + 1 } : { ...s, a: s.a + 1 }
      if (e.type === "autogol") return home ? { ...s, a: s.a + 1 } : { ...s, h: s.h + 1 }
      return s
    },
    { h: 0, a: 0 },
  )
  const label: Record<string, string> = { gol: "Gol", penal: "Penal", autogol: "Autogol", amarilla: "Amarilla", roja: "Roja", azul: "Azul", cambio: "Cambio", mvp: "MVP" }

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
          <SheetDescription>Queda en la bitácora con el motivo. Tabla, goleo y suspensiones se recalculan.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <p className="font-display text-center text-5xl font-black tabular-nums">
            {score.h}-{score.a}
          </p>
          <ul className="divide-y rounded-xl border text-sm">
            {events.length === 0 && <li className="p-3 text-muted-foreground">Sin eventos.</li>}
            {events.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-2">
                <span className="w-16 text-xs text-muted-foreground">{label[e.type]}</span>
                <span className="flex-1 truncate">
                  {e.player} <span className="text-muted-foreground">({e.seasonTeamId === match.homeId ? match.home.name : match.away.name})</span>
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
              {[match.home, match.away].map((t) => (
                <Button
                  key={t.id}
                  size="sm"
                  variant={team === t.id ? "default" : "outline"}
                  onClick={() => {
                    setTeam(t.id)
                    setPlayerId("")
                  }}
                >
                  {t.name}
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
            <Button size="sm" variant="outline" className="w-full" disabled={!playerId} onClick={() => setEvents([...events, { id: crypto.randomUUID(), type: "gol", minute: null, seasonTeamId: team, playerId, player: options.find((o) => o.value === playerId)?.label ?? "", relatedPlayerId: null, syncId: null }])}>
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
            onClick={async () => {
              const body = { reason, events: events.filter((e) => e.playerId).map((e) => ({ type: e.type, seasonTeamId: e.seasonTeamId, playerId: e.playerId!, ...(e.relatedPlayerId ? { relatedPlayerId: e.relatedPlayerId } : {}), syncId: crypto.randomUUID() })) }
              const ok = await act(() => api(`/matches/${match.id}/result`, { method: "PUT", body }), { success: "Resultado corregido", invalidate: [["match"], ["standings"], ["stats"], ["rounds"]] })
              if (ok) setOpen(false)
            }}
          >
            Guardar corrección
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function SuspendSheet({ match }: { match: MatchDetail }) {
  const act = useAct()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" />}>
        <BanIcon /> Suspender
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Suspender o cancelar</SheetTitle>
          <SheetDescription>Un partido suspendido se reprograma después. Avisamos a los equipos.</SheetDescription>
        </SheetHeader>
        <div className="space-y-1.5 px-4">
          <Label htmlFor="s-reason">Motivo</Label>
          <Input id="s-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Lluvia, cancha inundada" />
        </div>
        <SheetFooter>
          {(["suspendido", "cancelado"] as const).map((st) => (
            <Button
              key={st}
              variant={st === "cancelado" ? "destructive" : "default"}
              disabled={reason.trim().length < 3}
              onClick={async () => {
                const ok = await act(() => api(`/matches/${match.id}/status`, { body: { status: st, reason } }), { success: st === "suspendido" ? "Partido suspendido" : "Partido cancelado", invalidate: [["match"], ["rounds"]] })
                if (ok) setOpen(false)
              }}
            >
              {st === "suspendido" ? "Suspender" : "Cancelar partido"}
            </Button>
          ))}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

// ---------------------------------------------------------------- pantalla

const tabs = [
  { id: "eventos", label: "Eventos" },
  { id: "alineaciones", label: "Alineaciones" },
  { id: "cedula", label: "Cédula" },
]

export function MatchScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { role } = useSession()
  const now = useNow(1000)
  const q = useApi<MatchDetail>(["match", id], `/matches/${id}`)
  const season = useApi<Season>(["season", q.data?.seasonId], q.data ? `/seasons/${q.data.seasonId}` : null)
  const tab = search.get("tab") ?? "eventos"

  return (
    <Query q={q} notFound={<NotFound what="este partido" href="/inicio" label="Ir al inicio" />}>
      {(m) => {
        const s = season.data
        if (!s) return null
        const t = (tid: string) => {
          const x = s.teams.find((y) => y.id === tid)!
          return { id: x.id, name: x.name, short: x.short, primary: x.primaryColor, secondary: x.secondaryColor }
        }
        const started = !["programado", "reprogramado", "suspendido", "cancelado"].includes(m.status)
        const { clock, period } = clockLabel(m.period, m.periodStartedAt, m.halfMinutes, now)
        const where = m.phase === "regular" ? `jornada ${m.round}` : "liguilla"
        const referee = m.referees.find((r) => r.role === "central")?.name ?? "Sin asignar"
        const sides = reportSides(m, s)
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link href={`/ligas/${s.leagueId}?tab=jornadas`} className="text-sm text-muted-foreground hover:text-foreground">
                ← {s.league.name}, {where}
              </Link>
              <div className="flex flex-wrap gap-2">
                {role === "admin" && ["programado", "reprogramado", "suspendido"].includes(m.status) && <RescheduleSheet match={m} season={s} />}
                {role === "admin" && ["programado", "reprogramado", "en_vivo", "medio_tiempo"].includes(m.status) && <SuspendSheet match={m} />}
                {role === "admin" && m.status === "validado" && <CorrectSheet match={m} />}
                {m.canCapture && !m.signedAt && !["suspendido", "cancelado"].includes(m.status) && (
                  <Button render={<Link href={`/partidos/${m.id}/arbitro`} />} nativeButton={false}>
                    <GavelIcon /> {started ? "Continuar registro" : "Registrar partido"}
                  </Button>
                )}
              </div>
            </div>

            <Scoreboard home={t(m.homeId)} away={t(m.awayId)} homeGoals={m.homeGoals} awayGoals={m.awayGoals} status={uiStatus(m.status)} clock={started ? clock : (m.time ?? "--:--")} period={started ? period : formatDate(m.date, { weekday: "short", day: "numeric", month: "short" })} league={`${s.league.name}, ${where}`} field={`${m.field ?? "Cancha por definir"}${m.venue ? `, ${m.venue}` : ""}. Árbitro: ${referee}`} />
            {m.homePens !== null && (
              <p className="text-center text-sm text-muted-foreground">
                Penales {m.homePens}-{m.awayPens}
              </p>
            )}
            {m.status === "forfeit" && <p className="text-center text-sm text-muted-foreground">No se presentó {m.forfeitBy === m.homeId ? m.home.name : m.away.name}.</p>}
            {(m.status === "suspendido" || m.status === "cancelado") && m.notes && <p className="text-center text-sm text-muted-foreground">Motivo: {m.notes}</p>}

            <UrlTabs tabs={tabs} active={tab} onChange={(x) => router.replace(`/partidos/${m.id}?tab=${x}`, { scroll: false })} />

            {tab === "eventos" && (
              <div className="mx-auto max-w-2xl rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                {m.events.length ? <MatchTimeline events={timelineOf(m)} /> : <p className="py-8 text-center text-sm text-muted-foreground">{started ? "Aún no hay goles ni tarjetas." : m.date ? `El partido es el ${formatDate(m.date).toLowerCase()} a las ${m.time}.` : "Fecha por definir."}</p>}
              </div>
            )}

            {tab === "alineaciones" && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                {[m.homeId, m.awayId].map((tid) => {
                  const players = m.lineups.filter((l) => l.seasonTeamId === tid && (l.checkedIn || l.starter))
                  const formation = players.find((p) => p.formation)?.formation ?? `${s.league.modality} 1-3-2-1`
                  return (
                    <div key={tid} className="space-y-2">
                      <Link href={`/equipos/${s.teams.find((x) => x.id === tid)?.teamId}`} className="font-display text-2xl font-extrabold hover:text-brand">
                        {t(tid).name}
                      </Link>
                      <p className="text-sm text-muted-foreground">{players.length ? `${players.filter((p) => p.checkedIn).length} presentes en el pase de lista` : "Sin alineación registrada"}</p>
                      {players.length > 0 && <LineupPitch formation={formation} players={players.map((p) => ({ number: p.number, name: p.name.split(" ").slice(-1)[0] ?? p.name }))} className="max-w-sm" />}
                    </div>
                  )
                })}
              </div>
            )}

            {tab === "cedula" &&
              (isClosed(m.status) || m.status === "finalizado" ? (
                <MatchReport league={s.league.name} round={where} date={formatDate(m.date, { day: "numeric", month: "long" })} field={m.field ?? ""} referee={referee} home={sides.home} away={sides.away} notes={m.notes ?? undefined} signed={!!m.signedAt} readOnly />
              ) : (
                <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">La cédula se genera cuando el árbitro termina el partido.</p>
              ))}
            {isLive(m.status) && <p className="text-center text-xs text-muted-foreground">Se actualiza solo cada 15 segundos.</p>}
          </div>
        )
      }}
    </Query>
  )
}
