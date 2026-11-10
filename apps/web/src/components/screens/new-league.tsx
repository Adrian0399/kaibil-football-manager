"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon } from "lucide-react"
import { toast } from "sonner"
import { restingTeams, roundCapacity, roundRobin } from "@kaibil/domain"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { Crest } from "@/components/sport/brand/crest"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { addDays, uid, weekdayOf } from "@/lib/proto/seed"
import { formatDate, referees, whoName } from "@/lib/proto/selectors"
import { stamp, useProto, useToday } from "@/lib/proto/store"
import type { LeagueRec, MatchRec, TeamRec, VenueRec } from "@/lib/proto/types"
import { RequireAuth, ScreenHeader } from "./shell"

const modalities = ["5v5", "6v6", "7v7", "9v9", "11v11"]
const weekDays = ["L", "M", "X", "J", "V", "S", "D"]
const dayNames: Record<string, string> = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado", D: "Domingo" }
const timeOptions = ["07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"]
const palette: [string, string][] = [
  ["#dc2626", "#ffffff"], ["#1d4ed8", "#facc15"], ["#047857", "#ffffff"], ["#6d28d9", "#fde047"], ["#ea580c", "#111827"],
  ["#0e7490", "#ffffff"], ["#be185d", "#fdf2f8"], ["#1f2937", "#f59e0b"], ["#ca8a04", "#1e293b"], ["#475569", "#f8fafc"],
]
const steps = ["Datos", "Equipos", "Formato", "Sede y horarios", "Revisión"]

type Draft = {
  name: string
  modality: string
  season: string
  category: string
  teamNames: string[]
  doubleRound: boolean
  win: number
  draw: number
  shootout: boolean
  qualify: number
  relegate: number
  venueId: string
  fields: string[]
  days: string[]
  times: string[]
  start: string
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase()
  return name.trim().slice(0, 3).toUpperCase() || "?"
}

/** Horarios de una jornada: cada día elegido × horarios × canchas. */
function roundSlots(d: Draft) {
  const startDay = weekDays.indexOf(weekdayOf(d.start))
  const days = [...d.days].sort((a, b) => ((weekDays.indexOf(a) - startDay + 7) % 7) - ((weekDays.indexOf(b) - startDay + 7) % 7))
  return days.flatMap((day) => {
    const offset = (weekDays.indexOf(day) - startDay + 7) % 7
    return [...d.times].sort().flatMap((time) => d.fields.map((field) => ({ offset, time, field })))
  })
}

function build(d: Draft, refs: string[]) {
  const leagueId = uid("l")
  const teams: TeamRec[] = d.teamNames.map((name, i) => {
    const [primary, secondary] = palette[i % palette.length]!
    return { id: `${leagueId}-t${i}`, leagueId, name: name.trim(), short: initials(name), primary, secondary, coach: "Por asignar", playerIds: [], formation: "", lineup: [] }
  })
  const ids = teams.map((t) => t.id)
  const pairings = roundRobin(ids, { doubleRound: d.doubleRound })
  const totalRounds = pairings.length ? Math.max(...pairings.map((p) => p.round)) : 0
  const slots = roundSlots(d)
  const matches: MatchRec[] = []
  for (let r = 1; r <= totalRounds; r++) {
    pairings
      .filter((p) => p.round === r)
      .forEach((p, i) => {
        const slot = slots[i % slots.length]!
        matches.push({
          id: `${leagueId}-r${r}-${i}`,
          leagueId,
          round: r,
          phase: "regular",
          homeId: p.home,
          awayId: p.away,
          date: addDays(d.start, (r - 1) * 7 + slot.offset),
          time: slot.time,
          field: slot.field,
          status: "programado",
          period: "previo",
          homeGoals: 0,
          awayGoals: 0,
          events: [],
          checkIn: { home: [], away: [] },
          refereeId: refs.length ? refs[i % refs.length]! : "",
          signed: false,
        })
      })
  }
  const league: LeagueRec = {
    id: leagueId,
    name: d.name.trim(),
    modality: d.modality,
    season: d.season.trim(),
    category: d.category,
    discipline: { yellowsForSuspension: 3, redGames: 1 },
    venueId: d.venueId,
    teamIds: ids,
    doubleRound: d.doubleRound,
    qualify: d.qualify,
    relegate: d.relegate,
    points: { win: d.win, draw: d.draw, loss: 0, ...(d.shootout ? { shootoutBonus: 1 } : {}) },
    days: d.days,
    fields: d.fields,
    times: [...d.times].sort(),
    totalRounds,
  }
  return { league, teams, matches, pairings }
}

// ---------------------------------------------------------------- piezas

function Chip({ on, onClick, children, disabled, label }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
        on ? "bg-brand text-brand-contrast" : "ring-1 ring-foreground/15 hover:bg-muted",
      )}
    >
      {children}
    </button>
  )
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Stepper({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1">
      {steps.map((s, i) => (
        <li key={s} className="min-w-0 flex-1">
          <button
            type="button"
            disabled={i > step}
            onClick={() => onJump(i)}
            aria-current={i === step ? "step" : undefined}
            className="w-full space-y-1.5 text-left disabled:cursor-default"
          >
            <span className={cn("block h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-muted")} />
            <span className={cn("flex items-center gap-1 text-xs whitespace-nowrap", i === step ? "font-semibold" : "text-muted-foreground")}>
              {i < step && <CheckIcon className="size-3" />}
              {i + 1}. {s}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

// ---------------------------------------------------------------- pantalla

export function NewLeagueScreen() {
  const today = useToday()
  if (!today) return null
  return (
    <RequireAuth roles={["admin"]}>
      <Wizard today={today} />
    </RequireAuth>
  )
}

function Wizard({ today }: { today: string }) {
  const { state, dispatch } = useProto()
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>(() => ({
    name: "",
    modality: "7v7",
    season: "Clausura 2027",
    category: "Varonil libre",
    teamNames: Array.from({ length: 8 }, (_, i) => `Equipo ${i + 1}`),
    doubleRound: false,
    win: 3,
    draw: 1,
    shootout: false,
    qualify: 4,
    relegate: 0,
    venueId: state.venues[0]?.id ?? "",
    fields: [],
    days: [weekdayOf(addDays(today, 7))],
    times: ["19:00", "20:00"],
    start: addDays(today, 7),
  }))
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }))

  const venues: VenueRec[] = state.venues
  const venue = venues.find((v) => v.id === d.venueId)
  if (!venue) {
    return (
      <EmptyState
        icon={MapPinIcon}
        title="Primero da de alta una sede"
        description="La liga necesita una sede con canchas para armar el calendario."
        action={
          <Button render={<Link href="/sedes" />} nativeButton={false}>
            Ir a sedes
          </Button>
        }
      />
    )
  }
  const n = d.teamNames.length
  const slots = roundSlots(d)
  const cap = roundCapacity(n, slots.length)
  const names = d.teamNames.map((t) => t.trim().toLowerCase())
  const dupNames = names.some((t, i) => t && names.indexOf(t) !== i)
  const nameTaken = state.leagues.some((l) => l.name.trim().toLowerCase() === d.name.trim().toLowerCase())

  const valid = [
    d.name.trim().length >= 3 && !nameTaken && d.season.trim().length > 0,
    n >= 3 && d.teamNames.every((t) => t.trim()) && !dupNames,
    d.qualify < n,
    d.fields.length > 0 && d.days.length > 0 && d.times.length > 0 && !!d.start,
    cap.fits,
  ]

  const setCount = (count: number) => {
    const c = Math.max(3, Math.min(20, count))
    setD((p) => ({ ...p, teamNames: Array.from({ length: c }, (_, i) => p.teamNames[i] ?? `Equipo ${i + 1}`) }))
  }

  const refIds = referees(state).map((u) => u.id)
  const preview = step === 4 ? build(d, refIds) : null
  const resting = preview ? restingTeams(preview.teams.map((t) => t.id), preview.pairings) : null
  const lastDate = preview?.matches.reduce((max, m) => (m.date > max ? m.date : max), d.start)

  const create = () => {
    const { league, teams, matches } = build(d, refIds)
    dispatch({ type: "createLeague", league, teams, matches, at: stamp(), who: whoName(state) })
    toast.success(`${league.name} creada con ${league.totalRounds} jornadas`)
    router.push(`/ligas/${league.id}?tab=jornadas`)
  }

  return (
    <>
      <ScreenHeader title="Nueva liga" description="Cinco pasos. El calendario se genera solo al final." back={{ href: "/ligas", label: "Ligas" }} />
      <div className="mx-auto max-w-3xl space-y-6">
        <Stepper step={step} onJump={setStep} />

        <div className="space-y-5 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-6">
          {step === 0 && (
            <>
              <Field label="Nombre de la liga" htmlFor="nl-name" hint={nameTaken ? "Ya existe una liga con ese nombre." : undefined}>
                <Input id="nl-name" autoFocus placeholder="Ej. Liga Sabatina 7v7" value={d.name} onChange={(e) => set("name", e.target.value)} aria-invalid={nameTaken} />
              </Field>
              <Field label="Temporada" htmlFor="nl-season">
                <Input id="nl-season" value={d.season} onChange={(e) => set("season", e.target.value)} />
              </Field>
              <Field label="Categoría">
                <div className="flex flex-wrap gap-2">
                  {["Varonil libre", "Femenil", "Mixto", "Veteranos +40", "Juvenil sub-17"].map((c) => (
                    <Chip key={c} on={d.category === c} onClick={() => set("category", c)}>
                      {c}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Modalidad">
                <div className="flex flex-wrap gap-2">
                  {modalities.map((m) => (
                    <Chip key={m} on={d.modality === m} onClick={() => setD((p) => ({ ...p, modality: m, fields: [] }))}>
                      {m}
                    </Chip>
                  ))}
                </div>
              </Field>
            </>
          )}

          {step === 1 && (
            <>
              <Field label="Número de equipos" htmlFor="nl-count" hint={n % 2 ? "Con número impar, un equipo descansa cada jornada." : undefined}>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" aria-label="Quitar equipo" onClick={() => setCount(n - 1)} disabled={n <= 3}>
                    −
                  </Button>
                  <Input id="nl-count" type="number" min={3} max={20} className="w-20 text-center" value={n} onChange={(e) => setCount(Number(e.target.value) || 3)} />
                  <Button variant="outline" size="icon" aria-label="Agregar equipo" onClick={() => setCount(n + 1)} disabled={n >= 20}>
                    +
                  </Button>
                </div>
              </Field>
              <div className="grid gap-2 sm:grid-cols-2">
                {d.teamNames.map((t, i) => {
                  const [primary, secondary] = palette[i % palette.length]!
                  const dup = t.trim() && names.indexOf(t.trim().toLowerCase()) !== i
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <Crest initials={initials(t)} primary={primary} secondary={secondary} className="size-8 shrink-0" />
                      <Input
                        aria-label={`Equipo ${i + 1}`}
                        value={t}
                        aria-invalid={!!dup}
                        onChange={(e) => setD((p) => ({ ...p, teamNames: p.teamNames.map((x, j) => (j === i ? e.target.value : x)) }))}
                      />
                    </div>
                  )
                })}
              </div>
              {dupNames && <p className="text-sm text-destructive">Hay equipos con el mismo nombre.</p>}
              <p className="text-xs text-muted-foreground">Cada DT recibe un enlace para completar su plantel. Los colores se pueden cambiar después.</p>
            </>
          )}

          {step === 2 && (
            <>
              <Field label="Formato">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Chip on={!d.doubleRound} onClick={() => set("doubleRound", false)}>
                    Una vuelta: {n % 2 ? n : n - 1} jornadas
                  </Chip>
                  <Chip on={d.doubleRound} onClick={() => set("doubleRound", true)}>
                    Ida y vuelta: {(n % 2 ? n : n - 1) * 2} jornadas
                  </Chip>
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Puntos por victoria" htmlFor="nl-win">
                  <Input id="nl-win" type="number" min={1} max={5} value={d.win} onChange={(e) => set("win", Number(e.target.value) || 3)} />
                </Field>
                <Field label="Puntos por empate" htmlFor="nl-draw">
                  <Input id="nl-draw" type="number" min={0} max={3} value={d.draw} onChange={(e) => set("draw", Number(e.target.value) || 0)} />
                </Field>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                <div>
                  <Label htmlFor="nl-shoot">Penales en empate</Label>
                  <p className="text-xs text-muted-foreground">El ganador de la tanda suma 1 punto extra.</p>
                </div>
                <Switch id="nl-shoot" checked={d.shootout} onCheckedChange={(v) => set("shootout", v)} />
              </div>
              <Field label="Liguilla" hint={d.qualify ? `Clasifican los ${d.qualify} primeros.` : "Campeón: el primer lugar de la tabla."}>
                <div className="flex flex-wrap gap-2">
                  {[0, 2, 4, 8].map((q) => (
                    <Chip key={q} on={d.qualify === q} disabled={q >= n} onClick={() => set("qualify", q)}>
                      {q ? `${q} equipos` : "Sin liguilla"}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Descenso">
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2, 3].map((r) => (
                    <Chip key={r} on={d.relegate === r} disabled={r >= n - d.qualify && r > 0} onClick={() => set("relegate", r)}>
                      {r ? `${r} ${r === 1 ? "equipo" : "equipos"}` : "Sin descenso"}
                    </Chip>
                  ))}
                </div>
              </Field>
            </>
          )}

          {step === 3 && (
            <>
              <Field label="Sede">
                <div className="flex flex-wrap gap-2">
                  {venues.map((v) => (
                    <Chip key={v.id} on={d.venueId === v.id} onClick={() => setD((p) => ({ ...p, venueId: v.id, fields: [] }))}>
                      {v.name}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Canchas" hint={`Solo se pueden elegir canchas aptas para ${d.modality}.`}>
                <div className="flex flex-wrap gap-2">
                  {venue.fields.map((f) => {
                    const ok = f.modalities.includes(d.modality)
                    return (
                      <Chip key={f.id} on={d.fields.includes(f.name)} disabled={!ok} onClick={() => set("fields", toggle(d.fields, f.name))}>
                        {f.name}
                        {!ok && <span className="ml-1 text-xs">({f.modalities.join(", ")})</span>}
                      </Chip>
                    )
                  })}
                </div>
              </Field>
              <Field label="Días de juego">
                <div className="flex flex-wrap gap-2">
                  {weekDays.map((w) => (
                    <Chip key={w} label={dayNames[w]} on={d.days.includes(w)} onClick={() => set("days", toggle(d.days, w))}>
                      {w}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Horarios">
                <div className="flex flex-wrap gap-2">
                  {timeOptions.map((t) => (
                    <Chip key={t} on={d.times.includes(t)} onClick={() => set("times", toggle(d.times, t))}>
                      {t}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label="Primera jornada" htmlFor="nl-start" hint={d.start ? `${formatDate(d.start)}. Las jornadas siguientes van cada semana.` : undefined}>
                <Input id="nl-start" type="date" min={today} value={d.start} onChange={(e) => set("start", e.target.value)} className="w-48" />
              </Field>
              {d.fields.length > 0 && d.days.length > 0 && d.times.length > 0 && (
                <NoticeBar tone={cap.fits ? "info" : "urgente"}>
                  {cap.fits
                    ? `Caben ${cap.available} partidos por jornada y se necesitan ${cap.needed}.`
                    : `Faltan ${cap.missing} horarios: se necesitan ${cap.needed} partidos por jornada y solo hay ${cap.available}. Agrega canchas, días u horarios.`}
                </NoticeBar>
              )}
            </>
          )}

          {step === 4 && preview && (
            <div className="space-y-5">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Equipos", n],
                  ["Jornadas", preview.league.totalRounds],
                  ["Partidos", preview.matches.length],
                  ["Por jornada", `${cap.needed}/${cap.available}`],
                ].map(([label, v]) => (
                  <div key={label}>
                    <dd className="font-display text-4xl leading-none font-black tabular-nums">{v}</dd>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-muted-foreground">
                {preview.league.name}, {d.modality}, en {venue.name}. Del {formatDate(d.start, { day: "numeric", month: "long" })} al {formatDate(lastDate!, { day: "numeric", month: "long", year: "numeric" })}.{" "}
                {d.qualify ? `Liguilla con ${d.qualify}.` : "Sin liguilla."} {d.relegate ? `Descienden ${d.relegate}.` : ""}
              </p>
              {!cap.fits && <NoticeBar tone="urgente">La jornada no cabe en los horarios elegidos. Regresa al paso 4.</NoticeBar>}
              <section className="space-y-2">
                <h3 className="font-display text-xl font-extrabold">Jornada 1</h3>
                <ul className="divide-y rounded-xl border">
                  {preview.matches
                    .filter((m) => m.round === 1)
                    .map((m) => {
                      const h = preview.teams.find((t) => t.id === m.homeId)!
                      const a = preview.teams.find((t) => t.id === m.awayId)!
                      return (
                        <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                          <span className="w-24 shrink-0 text-xs text-muted-foreground">
                            {formatDate(m.date, { weekday: "short", day: "numeric" })} {m.time}
                          </span>
                          <span className="flex-1 truncate font-medium">
                            {h.name} vs {a.name}
                          </span>
                          <span className="text-xs text-muted-foreground">{m.field}</span>
                        </li>
                      )
                    })}
                </ul>
                {resting?.get(1) && <p className="text-xs text-muted-foreground">Descansa: {preview.teams.find((t) => t.id === resting.get(1))?.name}</p>}
              </section>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          {step === 0 ? (
            <Button variant="ghost" render={<Link href="/ligas" />} nativeButton={false}>
              Cancelar
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setStep(step - 1)}>
              <ChevronLeftIcon /> Atrás
            </Button>
          )}
          {step < steps.length - 1 ? (
            <Button disabled={!valid[step]} onClick={() => setStep(step + 1)}>
              Siguiente <ChevronRightIcon />
            </Button>
          ) : (
            <Button disabled={!valid.every(Boolean)} onClick={create}>
              <CheckIcon /> Crear liga y calendario
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
