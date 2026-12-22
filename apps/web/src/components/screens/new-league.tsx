"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { restingTeams, roundCapacity, roundRobin, scheduleSeason, slotsPerWeek } from "@kaibil/domain"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { Crest } from "@/components/sport/brand/crest"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { api, errorMessage } from "@/lib/api/client"
import { useApi } from "@/lib/api/hooks"
import type { League, Venue } from "@/lib/api/types"
import { formatDate, useToday } from "./common"
import { RequireAuth, ScreenHeader } from "./shell"

const modalities = ["5v5", "6v6", "7v7", "9v9", "11v11"]
const categories = [
  { id: "varonil", label: "Varonil" },
  { id: "femenil", label: "Femenil" },
  { id: "mixto", label: "Mixto" },
  { id: "veteranos", label: "Veteranos" },
  { id: "juvenil", label: "Juvenil" },
  { id: "infantil", label: "Infantil" },
  { id: "libre", label: "Libre" },
]
const weekdays = [
  { n: 1, short: "L", name: "Lunes" },
  { n: 2, short: "M", name: "Martes" },
  { n: 3, short: "X", name: "Miércoles" },
  { n: 4, short: "J", name: "Jueves" },
  { n: 5, short: "V", name: "Viernes" },
  { n: 6, short: "S", name: "Sábado" },
  { n: 0, short: "D", name: "Domingo" },
]
const palette: [string, string][] = [
  ["#dc2626", "#ffffff"], ["#1d4ed8", "#facc15"], ["#047857", "#ffffff"], ["#6d28d9", "#fde047"], ["#ea580c", "#111827"],
  ["#0e7490", "#ffffff"], ["#be185d", "#fdf2f8"], ["#1f2937", "#f59e0b"], ["#ca8a04", "#1e293b"], ["#475569", "#f8fafc"],
]
const steps = ["Datos", "Equipos", "Reglas", "Sede y horarios", "Revisión"]

type Day = { weekday: number; firstTime: string; slotMinutes: number; slots: number; fields: string[] }
type Draft = {
  name: string
  season: string
  modality: string
  category: string
  teams: string[]
  doubleRound: boolean
  win: number
  draw: number
  shootout: boolean
  qualified: 0 | 2 | 4 | 8 | 16
  series: "unico" | "mejor_de_3"
  drawTiebreak: "penales" | "shootout" | "posicion_tabla"
  thirdPlace: boolean
  minAttendance: number
  relegated: number
  blueCard: boolean
  assists: boolean
  venueId: string
  days: Day[]
  start: string
  excluded: string[]
}

const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean)
  return (w.length > 1 ? w.slice(0, 3).map((x) => x[0]).join("") : name.trim().slice(0, 3)).toUpperCase() || "?"
}
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Chip({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={cn("rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40", on ? "bg-brand text-brand-contrast" : "ring-1 ring-foreground/15 hover:bg-muted")}>
      {children}
    </button>
  )
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Wizard({ today, venues, leagues }: { today: string; venues: Venue[]; leagues: League[] }) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState("")
  const nextWeek = (() => {
    const d = new Date(`${today}T12:00:00`)
    d.setDate(d.getDate() + 7)
    return d.toISOString().slice(0, 10)
  })()
  const [d, setD] = useState<Draft>({
    name: "",
    season: "Clausura 2027",
    modality: "7v7",
    category: "varonil",
    teams: Array.from({ length: 8 }, (_, i) => `Equipo ${i + 1}`),
    doubleRound: false,
    win: 3,
    draw: 1,
    shootout: false,
    qualified: 4,
    series: "unico",
    drawTiebreak: "posicion_tabla",
    thirdPlace: false,
    minAttendance: 0,
    relegated: 0,
    blueCard: false,
    assists: false,
    venueId: venues[0]?.id ?? "",
    days: [{ weekday: new Date(`${nextWeek}T12:00:00`).getDay(), firstTime: "19:00", slotMinutes: 60, slots: 3, fields: [] }],
    start: nextWeek,
    excluded: [],
  })
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }))
  const venue = venues.find((v) => v.id === d.venueId)
  const okFields = (venue?.fields ?? []).filter((f) => f.active && f.modalities.includes(d.modality))
  const n = d.teams.length
  const names = d.teams.map((t) => t.trim().toLowerCase())
  const dup = names.some((t, i) => t && names.indexOf(t) !== i)
  const nameTaken = leagues.some((l) => l.name.trim().toLowerCase() === d.name.trim().toLowerCase())
  const cap = roundCapacity(n, slotsPerWeek(d.days))
  const ids = d.teams.map((_, i) => String(i))
  const pairings = roundRobin(ids, { doubleRound: d.doubleRound })
  const plan = step === 4 ? scheduleSeason({ pairings, startDate: d.start, days: d.days, excludedDates: d.excluded }) : null
  const byes = restingTeams(ids, pairings)
  const fieldName = (id: string) => okFields.find((f) => f.id === id)?.name ?? ""

  const valid = [
    d.name.trim().length >= 3 && !nameTaken && d.season.trim().length >= 3,
    n >= 2 && d.teams.every((t) => t.trim().length >= 2) && !dup,
    d.qualified <= n && d.relegated + d.qualified <= n,
    !!venue && d.days.length > 0 && d.days.every((x) => x.fields.length > 0) && !!d.start && cap.fits,
    !!plan && plan.unscheduledRounds.length === 0,
  ]

  const config = {
    slots: Math.max(n, 2),
    doubleRound: d.doubleRound,
    points: { win: d.win, draw: d.draw, loss: 0, ...(d.shootout ? { shootoutBonus: 1 } : {}) },
    playoffs: { qualified: d.qualified, series: d.series, drawTiebreak: d.drawTiebreak, thirdPlace: d.thirdPlace, minAttendance: d.minAttendance },
    promotion: { relegated: d.relegated, promoted: 0 },
    discipline: { yellowsForSuspension: 3, redGames: 1, secondYellowIsRed: true, blueCard: { enabled: d.blueCard, minutes: 5 } },
    stats: { assists: d.assists, mvp: false },
  }

  const create = async (publish: boolean) => {
    let leagueId = ""
    try {
      setBusy("Creando la liga…")
      const league = await api<{ id: string }>("/leagues", { body: { name: d.name.trim(), modality: d.modality, category: d.category, venueId: d.venueId } })
      leagueId = league.id
      setBusy("Creando la temporada…")
      const season = await api<{ id: string }>("/seasons", { body: { leagueId, name: d.season.trim(), config, schedule: { startDate: d.start, days: d.days, excludedDates: d.excluded } } })
      setBusy("Inscribiendo equipos…")
      for (const [i, t] of d.teams.entries()) {
        const [primary, secondary] = palette[i % palette.length]!
        await api(`/seasons/${season.id}/teams`, { body: { team: { name: t.trim(), short: initials(t), primaryColor: primary, secondaryColor: secondary } } })
      }
      setBusy("Generando el calendario…")
      await api(`/seasons/${season.id}/calendar`, { method: "POST" })
      if (publish) await api(`/seasons/${season.id}/publish`, { method: "POST" })
      toast.success(publish ? "Liga creada y calendario publicado" : "Liga creada con el calendario en borrador")
      router.push(`/ligas/${leagueId}?tab=${publish ? "jornadas" : "temporada"}`)
    } catch (e) {
      toast.error(errorMessage(e))
      if (leagueId) router.push(`/ligas/${leagueId}?tab=temporada`)
    } finally {
      setBusy("")
    }
  }

  if (!venues.length) {
    return <EmptyState icon={MapPinIcon} title="Primero da de alta una sede" description="La liga necesita una sede con canchas para armar el calendario." action={<Button render={<Link href="/sedes" />} nativeButton={false}>Ir a sedes</Button>} />
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ol className="flex gap-2 overflow-x-auto pb-1">
        {steps.map((s, i) => (
          <li key={s} className="min-w-0 flex-1">
            <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} className="w-full space-y-1.5 text-left disabled:cursor-default">
              <span className={cn("block h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-muted")} />
              <span className={cn("flex items-center gap-1 text-xs whitespace-nowrap", i === step ? "font-semibold" : "text-muted-foreground")}>
                {i < step && <CheckIcon className="size-3" />}
                {i + 1}. {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="space-y-5 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:p-6">
        {step === 0 && (
          <>
            <Field label="Nombre de la liga" htmlFor="nl-name" hint={nameTaken ? "Ya existe una liga con ese nombre." : "Una liga es una división. Otra división es otra liga."}>
              <Input id="nl-name" autoFocus placeholder="Ej. Liga Sabatina 7v7" value={d.name} onChange={(e) => set("name", e.target.value)} aria-invalid={nameTaken} />
            </Field>
            <Field label="Primera temporada" htmlFor="nl-season">
              <Input id="nl-season" value={d.season} onChange={(e) => set("season", e.target.value)} />
            </Field>
            <Field label="Categoría">
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <Chip key={c.id} on={d.category === c.id} onClick={() => set("category", c.id)}>
                    {c.label}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label="Modalidad">
              <div className="flex flex-wrap gap-2">
                {modalities.map((m) => (
                  <Chip key={m} on={d.modality === m} onClick={() => setD((p) => ({ ...p, modality: m, days: p.days.map((x) => ({ ...x, fields: [] })) }))}>
                    {m}
                  </Chip>
                ))}
              </div>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <Field label="Número de equipos" hint={n % 2 ? "Con número impar, un equipo descansa cada jornada." : undefined}>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" aria-label="Quitar equipo" disabled={n <= 2} onClick={() => set("teams", d.teams.slice(0, -1))}>
                  −
                </Button>
                <span className="font-display w-12 text-center text-3xl font-black">{n}</span>
                <Button variant="outline" size="icon" aria-label="Agregar equipo" disabled={n >= 32} onClick={() => set("teams", [...d.teams, `Equipo ${n + 1}`])}>
                  +
                </Button>
              </div>
            </Field>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {d.teams.map((t, i) => {
                const [p, s] = palette[i % palette.length]!
                return (
                  <div key={i} className="flex items-center gap-2">
                    <Crest initials={initials(t)} primary={p} secondary={s} className="size-8 shrink-0" />
                    <Input aria-label={`Equipo ${i + 1}`} value={t} onChange={(e) => set("teams", d.teams.map((x, j) => (j === i ? e.target.value : x)))} aria-invalid={!!t.trim() && names.indexOf(t.trim().toLowerCase()) !== i} />
                  </div>
                )
              })}
            </div>
            {dup && <p className="text-sm text-destructive">Hay equipos con el mismo nombre.</p>}
            <p className="text-xs text-muted-foreground">Después invitas a cada DT desde Usuarios; ellos invitan a sus jugadores.</p>
          </>
        )}

        {step === 2 && (
          <>
            <Field label="Formato">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Chip on={!d.doubleRound} onClick={() => set("doubleRound", false)}>
                  Una vuelta
                </Chip>
                <Chip on={d.doubleRound} onClick={() => set("doubleRound", true)}>
                  Ida y vuelta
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
            {(
              [
                ["shootout", "Penales en empate (+1 punto al ganador)"],
                ["blueCard", "Tarjeta azul (expulsión temporal de 5 minutos)"],
                ["assists", "Registrar asistencias (pases de gol)"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="flex items-center justify-between gap-4 rounded-lg border p-3">
                <Label htmlFor={`nl-${k}`}>{label}</Label>
                <Switch id={`nl-${k}`} checked={d[k]} onCheckedChange={(v) => set(k, v)} />
              </div>
            ))}
            <Field label="Liguilla" hint={d.qualified ? `Clasifican los ${d.qualified} primeros.` : "Campeón: el primer lugar de la tabla."}>
              <div className="flex flex-wrap gap-2">
                {([0, 2, 4, 8, 16] as const).map((q) => (
                  <Chip key={q} on={d.qualified === q} disabled={q > n} onClick={() => set("qualified", q)}>
                    {q ? `${q} equipos` : "Sin liguilla"}
                  </Chip>
                ))}
              </div>
            </Field>
            {d.qualified > 0 && (
              <>
                <Field label="Series">
                  <div className="flex flex-wrap gap-2">
                    <Chip on={d.series === "unico"} onClick={() => set("series", "unico")}>
                      Partido único
                    </Chip>
                    <Chip on={d.series === "mejor_de_3"} onClick={() => set("series", "mejor_de_3")}>
                      Mejor de 3
                    </Chip>
                  </div>
                </Field>
                <Field label="Si un partido de liguilla termina empatado">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["penales", "Penales"],
                        ["shootout", "Shootouts"],
                        ["posicion_tabla", "Avanza el mejor de la tabla"],
                      ] as const
                    ).map(([id, label]) => (
                      <Chip key={id} on={d.drawTiebreak === id} onClick={() => set("drawTiebreak", id)}>
                        {label}
                      </Chip>
                    ))}
                  </div>
                </Field>
                <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                  <Label htmlFor="nl-third">Partido por el tercer lugar</Label>
                  <Switch id="nl-third" checked={d.thirdPlace} onCheckedChange={(v) => set("thirdPlace", v)} />
                </div>
                <Field label="Mínimo de partidos asistidos para jugar la liguilla" htmlFor="nl-att" hint="Cuenta el pase de lista en fase regular. 0 = sin mínimo.">
                  <Input id="nl-att" type="number" min={0} max={40} className="w-24" value={d.minAttendance} onChange={(e) => set("minAttendance", Math.max(0, Number(e.target.value) || 0))} />
                </Field>
              </>
            )}
            <Field label="Descenso">
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2, 3].map((r) => (
                  <Chip key={r} on={d.relegated === r} disabled={r > 0 && r + d.qualified > n} onClick={() => set("relegated", r)}>
                    {r ? `${r} ${r === 1 ? "equipo" : "equipos"}` : "Sin descenso"}
                  </Chip>
                ))}
              </div>
            </Field>
          </>
        )}

        {step === 3 && venue && (
          <>
            <Field label="Sede">
              <div className="flex flex-wrap gap-2">
                {venues.map((v) => (
                  <Chip key={v.id} on={d.venueId === v.id} onClick={() => setD((p) => ({ ...p, venueId: v.id, days: p.days.map((x) => ({ ...x, fields: [] })) }))}>
                    {v.name}
                  </Chip>
                ))}
              </div>
            </Field>
            {!okFields.length && <NoticeBar tone="urgente">Esta sede no tiene canchas activas para {d.modality}.</NoticeBar>}
            {d.days.map((day, i) => {
              const upd = (patch: Partial<Day>) => set("days", d.days.map((x, j) => (j === i ? { ...x, ...patch } : x)))
              return (
                <div key={i} className="space-y-3 rounded-xl border p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {weekdays.map((w) => (
                      <Chip key={w.n} on={day.weekday === w.n} onClick={() => upd({ weekday: w.n })}>
                        {w.short}
                      </Chip>
                    ))}
                    {d.days.length > 1 && (
                      <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Quitar día" onClick={() => set("days", d.days.filter((_, j) => j !== i))}>
                        <Trash2Icon />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Primer partido" htmlFor={`d-t-${i}`}>
                      <Input id={`d-t-${i}`} type="time" value={day.firstTime} onChange={(e) => upd({ firstTime: e.target.value })} />
                    </Field>
                    <Field label="Minutos por partido" htmlFor={`d-m-${i}`}>
                      <Input id={`d-m-${i}`} type="number" min={20} max={240} value={day.slotMinutes} onChange={(e) => upd({ slotMinutes: Number(e.target.value) || 60 })} />
                    </Field>
                    <Field label="Partidos por cancha" htmlFor={`d-s-${i}`}>
                      <Input id={`d-s-${i}`} type="number" min={1} max={16} value={day.slots} onChange={(e) => upd({ slots: Math.max(1, Number(e.target.value) || 1) })} />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {okFields.map((f) => (
                      <Chip key={f.id} on={day.fields.includes(f.id)} onClick={() => upd({ fields: toggle(day.fields, f.id) })}>
                        {f.name}
                      </Chip>
                    ))}
                  </div>
                </div>
              )
            })}
            <Button variant="outline" size="sm" onClick={() => set("days", [...d.days, { weekday: 6, firstTime: "09:00", slotMinutes: 60, slots: 4, fields: [] }])}>
              <PlusIcon /> Otro día de juego
            </Button>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Primera jornada" htmlFor="nl-start" hint="Cada jornada es una semana.">
                <Input id="nl-start" type="date" min={today} value={d.start} onChange={(e) => set("start", e.target.value)} />
              </Field>
              <Field label="Fechas excluidas (festivos)" hint={d.excluded.map((x) => formatDate(x, { day: "numeric", month: "short" })).join(", ") || "Ninguna"}>
                <Input type="date" min={today} aria-label="Agregar fecha excluida" onChange={(e) => e.target.value && set("excluded", [...new Set([...d.excluded, e.target.value])].sort())} />
              </Field>
            </div>
            {d.excluded.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => set("excluded", [])}>
                Quitar fechas excluidas
              </Button>
            )}
            <NoticeBar tone={cap.fits ? "info" : "urgente"}>{cap.fits ? `Caben ${cap.available} partidos por semana; cada jornada necesita ${cap.needed}.` : `Faltan ${cap.missing} horarios por jornada: agrega canchas, partidos por cancha u otro día.`}</NoticeBar>
          </>
        )}

        {step === 4 && plan && (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ["Equipos", n],
                ["Jornadas", new Set(pairings.map((p) => p.round)).size],
                ["Partidos", pairings.length],
                ["Por semana", `${cap.needed}/${cap.available}`],
              ].map(([l, v]) => (
                <div key={l as string}>
                  <dd className="font-display text-4xl leading-none font-black tabular-nums">{v}</dd>
                  <dt className="text-xs text-muted-foreground">{l}</dt>
                </div>
              ))}
            </dl>
            {plan.skippedWeeks.length > 0 && <p className="text-sm text-muted-foreground">{plan.skippedWeeks.length} semana(s) se recorren por fechas excluidas.</p>}
            {plan.unscheduledRounds.length > 0 && <NoticeBar tone="urgente">No caben las jornadas {plan.unscheduledRounds.join(", ")}. Regresa al paso 4.</NoticeBar>}
            <section className="space-y-2">
              <h3 className="font-display text-xl font-extrabold">Jornada 1</h3>
              <ul className="divide-y rounded-xl border">
                {plan.matches
                  .filter((m) => m.round === 1)
                  .map((m) => (
                    <li key={`${m.home}-${m.away}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className="w-28 shrink-0 text-xs text-muted-foreground">
                        {formatDate(m.date, { weekday: "short", day: "numeric" })} {m.time}
                      </span>
                      <span className="flex-1 truncate font-medium">
                        {d.teams[Number(m.home)]} vs {d.teams[Number(m.away)]}
                      </span>
                      <span className="text-xs text-muted-foreground">{fieldName(m.field)}</span>
                    </li>
                  ))}
              </ul>
              {byes.get(1) && <p className="text-xs text-muted-foreground">Descansa: {d.teams[Number(byes.get(1))]}</p>}
            </section>
            <p className="text-xs text-muted-foreground">Al crear, el servidor vuelve a acomodar los horarios tomando en cuenta otras ligas en las mismas canchas y los bloqueos.</p>
            {busy && <p className="text-sm font-medium">{busy}</p>}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        {step === 0 ? (
          <Button variant="ghost" render={<Link href="/ligas" />} nativeButton={false}>
            Cancelar
          </Button>
        ) : (
          <Button variant="outline" disabled={!!busy} onClick={() => setStep(step - 1)}>
            <ChevronLeftIcon /> Atrás
          </Button>
        )}
        {step < 4 ? (
          <Button disabled={!valid[step]} onClick={() => setStep(step + 1)}>
            Siguiente <ChevronRightIcon />
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" disabled={!valid.every(Boolean) || !!busy} onClick={() => create(false)}>
              Crear en borrador
            </Button>
            <Button disabled={!valid.every(Boolean) || !!busy} onClick={() => create(true)}>
              <CheckIcon /> Crear y publicar
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Nueva temporada de una liga existente, con las reglas, horarios y equipos de la anterior (ROADMAP 10.1). */
function NewSeason({ leagueId, fromId, today }: { leagueId: string; fromId: string; today: string }) {
  const router = useRouter()
  const qc = useQueryClient()
  const [name, setName] = useState("")
  const [start, setStart] = useState(today)
  const [teams, setTeams] = useState(true)
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
      <Field label="Nombre de la temporada" htmlFor="ns-name">
        <Input id="ns-name" placeholder="Ej. Clausura 2027" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Primera jornada" htmlFor="ns-start">
        <Input id="ns-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
        <Label htmlFor="ns-teams">Inscribir a los mismos equipos</Label>
        <Switch id="ns-teams" checked={teams} onCheckedChange={setTeams} />
      </div>
      <Button
        className="w-full"
        disabled={name.trim().length < 3}
        onClick={async () => {
          try {
            await api(`/seasons/${fromId}/clone`, { body: { name: name.trim(), startDate: start, teams } })
            // La liga en caché todavía apunta a la temporada cerrada
            await Promise.all([qc.invalidateQueries({ queryKey: ["league", leagueId] }), qc.invalidateQueries({ queryKey: ["leagues"] })])
            toast.success("Temporada creada. Revisa equipos y genera el calendario.")
            router.push(`/ligas/${leagueId}?tab=temporada`)
          } catch (e) {
            toast.error(errorMessage(e))
          }
        }}
      >
        Crear temporada
      </Button>
    </div>
  )
}

function Content() {
  const today = useToday()
  const search = useSearchParams()
  const venues = useApi<Venue[]>(["venues"], "/venues")
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  const from = search.get("desde")
  const league = search.get("liga")
  if (!today || !venues.data || !leagues.data) return null
  return (
    <>
      <ScreenHeader title={from ? "Nueva temporada" : "Nueva liga"} description={from ? "Con las reglas y horarios de la anterior." : "Cinco pasos. El calendario se genera solo al final."} back={{ href: league ? `/ligas/${league}` : "/ligas", label: league ? "Liga" : "Ligas" }} />
      {from && league ? <NewSeason leagueId={league} fromId={from} today={today} /> : <Wizard today={today} venues={venues.data} leagues={leagues.data} />}
    </>
  )
}

export function NewLeagueScreen() {
  return (
    <RequireAuth roles={["admin"]}>
      <Content />
    </RequireAuth>
  )
}
