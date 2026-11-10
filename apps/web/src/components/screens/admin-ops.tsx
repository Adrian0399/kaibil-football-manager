"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { BanknoteIcon, GavelIcon, PencilIcon, PlusIcon, SearchIcon, ShieldOffIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { StatTile } from "@/components/sport/admin/stat-tile"
import { Crest } from "@/components/sport/brand/crest"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { uid } from "@/lib/proto/seed"
import { formatDate, timeAgo, whoName } from "@/lib/proto/selectors"
import { stamp, useNow, useProto } from "@/lib/proto/store"
import type { PaymentRec, PaymentStatus, TeamRec } from "@/lib/proto/types"
import { RequireAuth, ScreenHeader } from "./shell"

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

function LeagueFilter({ value, onChange, all = "Todas las ligas" }: { value: string; onChange: (v: string) => void; all?: string }) {
  const { state } = useProto()
  return (
    <div role="radiogroup" aria-label="Liga" className="flex flex-wrap gap-2">
      {[{ id: "todas", name: all }, ...state.leagues].map((l) => (
        <button
          key={l.id}
          type="button"
          role="radio"
          aria-checked={value === l.id}
          onClick={() => onChange(l.id)}
          className={cn("rounded-full px-3 py-1 text-sm", value === l.id ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}
        >
          {l.name}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- equipos

function EditTeamSheet({ team, onClose }: { team: TeamRec; onClose: () => void }) {
  const { state, dispatch } = useProto()
  const [name, setName] = useState(team.name)
  const [short, setShort] = useState(team.short)
  const [primary, setPrimary] = useState(team.primary)
  const [secondary, setSecondary] = useState(team.secondary)
  const [coachId, setCoachId] = useState(team.coachId ?? "")
  const candidates = state.users.filter((u) => u.active && (u.roles.includes("dt") || u.roles.includes("jugador") || u.id === team.coachId))
  const options = [{ value: "", label: "Sin DT" }, ...candidates.map((u) => ({ value: u.id, label: `${u.name}${u.teamIds.length && u.id !== team.coachId ? ` (DT de ${u.teamIds.map((t) => state.teams[t]?.short).join(", ")})` : ""}` }))]
  const nameTaken = Object.values(state.teams).some((t) => t.id !== team.id && t.leagueId === team.leagueId && t.name.trim().toLowerCase() === name.trim().toLowerCase())

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Editar equipo</SheetTitle>
          <SheetDescription>{state.leagues.find((l) => l.id === team.leagueId)?.name}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="flex justify-center">
            <Crest initials={short || "?"} primary={primary} secondary={secondary} className="size-24" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="et-name">Nombre</Label>
            <Input id="et-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={nameTaken} />
            {nameTaken && <p className="text-xs text-destructive">Ya hay un equipo con ese nombre en la liga.</p>}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="et-short">Siglas</Label>
              <Input id="et-short" maxLength={3} value={short} onChange={(e) => setShort(e.target.value.toUpperCase())} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-p">Color 1</Label>
              <Input id="et-p" type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-9 p-1" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-s">Color 2</Label>
              <Input id="et-s" type="color" value={secondary} onChange={(e) => setSecondary(e.target.value)} className="h-9 p-1" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Director técnico</Label>
            <Select items={options} value={coachId} onValueChange={(v) => setCoachId(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value || "none"} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              ¿No tiene cuenta?{" "}
              <Link href="/admin/usuarios?invitar=dt" className="text-brand hover:underline">
                Invítalo como DT
              </Link>
              .
            </p>
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={name.trim().length < 3 || !short || nameTaken}
            onClick={() => {
              const coach = state.users.find((u) => u.id === coachId)
              dispatch({ type: "updateTeam", teamId: team.id, patch: { name: name.trim(), short, primary, secondary, coachId: coachId || undefined, coach: coach?.name ?? "Por asignar" }, at: stamp(), who: whoName(state) })
              toast.success("Equipo actualizado")
              onClose()
            }}
          >
            Guardar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export function TeamsAdminScreen() {
  const { state } = useProto()
  const [league, setLeague] = useState("todas")
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<TeamRec | null>(null)
  const teams = Object.values(state.teams)
    .filter((t) => league === "todas" || t.leagueId === league)
    .filter((t) => !q || `${t.name} ${t.coach}`.toLowerCase().includes(q.toLowerCase()))
  const owed = (teamId: string) => state.payments.filter((p) => p.teamId === teamId && p.status !== "pagado").reduce((n, p) => n + p.amount, 0)

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Equipos" description="Datos, colores y DT de cada equipo." back={{ href: "/admin", label: "Administrar" }} />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <LeagueFilter value={league} onChange={setLeague} />
          <div className="relative ml-auto min-w-56">
            <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input placeholder="Buscar equipo o DT" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" aria-label="Buscar equipo" />
          </div>
        </div>
        {teams.length === 0 ? (
          <EmptyState icon={SearchIcon} title="Sin equipos" description="Los equipos se crean al dar de alta una liga." action={<Button render={<Link href="/admin/nueva-liga" />} nativeButton={false}>Nueva liga</Button>} />
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            {teams.map((t) => {
              const debt = owed(t.id)
              const pending = t.playerIds.filter((p) => state.players[p]?.status === "pendiente").length
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Link href={`/equipos/${t.id}`} className="min-w-48 flex-1">
                    <TeamBadge team={t} size="md" />
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {state.leagues.find((l) => l.id === t.leagueId)?.name} · DT {t.coachId ? t.coach : <span className="text-amber-700 dark:text-amber-400">sin asignar</span>}
                    </span>
                  </Link>
                  <span className="w-24 text-sm text-muted-foreground">
                    {t.playerIds.length} jugadores{pending ? <span className="block text-xs">{pending} por validar</span> : null}
                  </span>
                  {state.config.modules.pagos && <span className={cn("w-24 text-right text-sm tabular-nums", debt > 0 ? "font-semibold text-red-700 dark:text-red-400" : "text-muted-foreground")}>{debt > 0 ? mxn.format(debt) : "Al corriente"}</span>}
                  <Button variant="outline" size="sm" onClick={() => setEditing(t)}>
                    <PencilIcon /> Editar
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {editing && <EditTeamSheet key={editing.id} team={editing} onClose={() => setEditing(null)} />}
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- disciplina

function SanctionSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { state, dispatch } = useProto()
  const [q, setQ] = useState("")
  const [pick, setPick] = useState<{ playerId: string; teamId: string } | null>(null)
  const [games, setGames] = useState(1)
  const [reason, setReason] = useState("")
  const matches = q.trim().length < 2 ? [] : Object.values(state.teams).flatMap((t) => t.playerIds.filter((pid) => state.players[pid]?.name.toLowerCase().includes(q.toLowerCase())).map((pid) => ({ playerId: pid, teamId: t.id }))).slice(0, 8)
  const close = () => {
    onOpenChange(false)
    setQ("")
    setPick(null)
    setGames(1)
    setReason("")
  }
  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Nueva sanción</SheetTitle>
          <SheetDescription>El jugador no aparece como elegible en la cédula mientras cumpla la sanción.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          {pick ? (
            <div className="flex items-center justify-between rounded-xl bg-muted p-3">
              <span>
                <span className="block font-semibold">{state.players[pick.playerId]?.name}</span>
                <span className="text-sm text-muted-foreground">{state.teams[pick.teamId]?.name}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setPick(null)}>
                Cambiar
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="sn-q">Jugador</Label>
              <Input id="sn-q" autoFocus placeholder="Escribe su nombre" value={q} onChange={(e) => setQ(e.target.value)} />
              <ul className="space-y-1">
                {matches.map((m) => (
                  <li key={`${m.playerId}-${m.teamId}`}>
                    <button type="button" onClick={() => setPick(m)} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
                      {state.players[m.playerId]?.name} <span className="text-muted-foreground">· {state.teams[m.teamId]?.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="sn-games">Partidos de suspensión</Label>
            <Input id="sn-games" type="number" min={1} max={20} value={games} onChange={(e) => setGames(Math.max(1, Number(e.target.value) || 1))} className="w-24" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sn-reason">Motivo</Label>
            <Textarea id="sn-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Agresión al árbitro reportada en la cédula" />
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={!pick || reason.trim().length < 5}
            onClick={() => {
              dispatch({ type: "addSanction", sanction: { id: uid("s"), playerId: pick!.playerId, teamId: pick!.teamId, kind: "manual", games, reason: reason.trim(), at: stamp(), active: true }, who: whoName(state) })
              toast.success("Sanción registrada. Avisamos al DT.")
              close()
            }}
          >
            <GavelIcon /> Aplicar sanción
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export function DisciplineScreen() {
  const { state, dispatch } = useProto()
  const now = useNow(60_000)
  const [league, setLeague] = useState("todas")
  const [open, setOpen] = useState(false)
  const list = state.sanctions.filter((s) => league === "todas" || state.teams[s.teamId]?.leagueId === league)
  const active = list.filter((s) => s.active)
  const history = list.filter((s) => !s.active)
  const kind = { roja: "Roja", amarillas: "Amarillas", manual: "Manual" }

  const Row = ({ s }: { s: (typeof list)[number] }) => {
    const p = state.players[s.playerId]
    const t = state.teams[s.teamId]
    return (
      <li className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", s.kind === "roja" ? "bg-red-600 text-white" : s.kind === "amarillas" ? "bg-yellow-400 text-black" : "bg-muted")}>{kind[s.kind]}</span>
        <span className="min-w-48 flex-1">
          <Link href={`/jugadores/${s.playerId}`} className="font-medium hover:underline">
            {p?.name}
          </Link>
          <span className="block text-xs text-muted-foreground">
            {t?.name} · {s.reason} · {now ? timeAgo(s.at, now) : ""}
          </span>
        </span>
        <span className="text-sm tabular-nums">{s.active ? `Faltan ${p?.suspendedGames ?? s.games} de ${s.games}` : "Cumplida"}</span>
        {s.active && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              dispatch({ type: "liftSanction", id: s.id, at: stamp(), who: whoName(state) })
              toast(`Sanción de ${p?.name} levantada`)
            }}
          >
            <ShieldOffIcon /> Levantar
          </Button>
        )}
      </li>
    )
  }

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader
        title="Disciplina"
        description="Suspensiones automáticas por roja y por amarillas acumuladas, y sanciones manuales."
        back={{ href: "/admin", label: "Administrar" }}
        actions={
          <Button onClick={() => setOpen(true)}>
            <PlusIcon /> Nueva sanción
          </Button>
        }
      />
      <div className="space-y-6">
        <LeagueFilter value={league} onChange={setLeague} />
        <div className="grid gap-3 sm:grid-cols-3">
          {state.leagues
            .filter((l) => league === "todas" || l.id === league)
            .map((l) => (
              <Link key={l.id} href={`/ligas/${l.id}?tab=reglas`} className="rounded-2xl bg-card p-4 text-sm ring-1 ring-foreground/10 hover:ring-brand">
                <span className="block font-semibold">{l.name}</span>
                <span className="text-muted-foreground">
                  {l.discipline.yellowsForSuspension} amarillas = 1 partido. Roja = {l.discipline.redGames} {l.discipline.redGames === 1 ? "partido" : "partidos"}.
                </span>
              </Link>
            ))}
        </div>
        <section className="space-y-2">
          <h2 className="font-display text-2xl font-extrabold">Activas ({active.length})</h2>
          {active.length ? (
            <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
              {active.map((s) => (
                <Row key={s.id} s={s} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nadie está suspendido.</p>
          )}
        </section>
        {history.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display text-2xl font-extrabold">Historial</h2>
            <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
              {history.map((s) => (
                <Row key={s.id} s={s} />
              ))}
            </ul>
          </section>
        )}
      </div>
      <SanctionSheet open={open} onOpenChange={setOpen} />
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- pagos

const statusStyles: Record<PaymentStatus, string> = {
  pagado: "text-emerald-700 dark:text-emerald-400",
  pendiente: "text-amber-700 dark:text-amber-400",
  vencido: "text-red-700 dark:text-red-400",
}
const statusLabels: Record<PaymentStatus, string> = { pagado: "Pagado", pendiente: "Pendiente", vencido: "Vencido" }

/** Estado de cuenta de un equipo. El admin registra pagos y cargos; el DT solo consulta. */
export function TeamAccount({ teamId, manage }: { teamId: string; manage: boolean }) {
  const { state, dispatch } = useProto()
  const [payId, setPayId] = useState<string | null>(null)
  const [method, setMethod] = useState<NonNullable<PaymentRec["method"]>>("efectivo")
  const [charge, setCharge] = useState(false)
  const [concept, setConcept] = useState("")
  const [amount, setAmount] = useState("")
  const items = state.payments.filter((p) => p.teamId === teamId).sort((a, b) => b.date.localeCompare(a.date))
  const owed = items.filter((i) => i.status !== "pagado").reduce((s, i) => s + i.amount, 0)
  const paying = items.find((i) => i.id === payId)
  const team = state.teams[teamId]!

  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b p-4">
        <div>
          <p className="text-sm text-muted-foreground">Estado de cuenta</p>
          <h3 className="font-display text-2xl leading-none font-extrabold">{team.name}</h3>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Saldo pendiente</p>
          <p className={cn("font-display text-3xl leading-none font-black tabular-nums", owed > 0 && "text-red-700 dark:text-red-400")}>{mxn.format(owed)}</p>
        </div>
      </header>
      <ul className="divide-y">
        {items.length === 0 && <li className="p-4 text-sm text-muted-foreground">Sin movimientos.</li>}
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate">{i.concept}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(i.date, { day: "numeric", month: "short" })}
                {i.method ? ` · ${i.method}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="font-medium tabular-nums">{mxn.format(i.amount)}</p>
                <p className={cn("text-xs font-medium", statusStyles[i.status])}>{statusLabels[i.status]}</p>
              </div>
              {manage && i.status !== "pagado" && (
                <Button size="sm" variant="outline" onClick={() => setPayId(i.id)}>
                  Cobrar
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {manage ? (
        <footer className="space-y-3 border-t p-4">
          {paying && (
            <div className="space-y-2 rounded-xl bg-muted/60 p-3">
              <p className="text-sm">
                Registrar pago de <strong>{paying.concept}</strong> por {mxn.format(paying.amount)}
              </p>
              <div className="flex flex-wrap gap-1">
                {(["efectivo", "transferencia", "tarjeta"] as const).map((m) => (
                  <Button key={m} size="sm" variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
                    {m[0]!.toUpperCase() + m.slice(1)}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setPayId(null)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    dispatch({ type: "pay", id: paying.id, method, at: stamp(), who: whoName(state) })
                    setPayId(null)
                    toast.success("Pago registrado")
                  }}
                >
                  Confirmar pago
                </Button>
              </div>
            </div>
          )}
          {charge ? (
            <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
              <Input placeholder="Concepto (p. ej. Multa por no presentarse)" value={concept} onChange={(e) => setConcept(e.target.value)} aria-label="Concepto" />
              <Input type="number" min={1} placeholder="Monto" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Monto" />
              <Button
                disabled={concept.trim().length < 3 || !(Number(amount) > 0)}
                onClick={() => {
                  dispatch({ type: "addPayment", payment: { id: uid("pay"), teamId, concept: concept.trim(), amount: Number(amount), date: new Date(stamp()).toISOString().slice(0, 10), status: "pendiente" }, at: stamp(), who: whoName(state) })
                  setCharge(false)
                  setConcept("")
                  setAmount("")
                  toast.success("Cargo agregado")
                }}
              >
                Agregar
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setCharge(true)}>
              <PlusIcon /> Nuevo cargo
            </Button>
          )}
        </footer>
      ) : (
        owed > 0 && (
          <footer className="border-t p-4 text-sm text-muted-foreground">
            Paga en la caseta de la sede o por transferencia y envía el comprobante a {state.config.contactPhone}. El pago en línea llega con el paquete Premium.
          </footer>
        )
      )}
    </section>
  )
}

export function PaymentsScreen() {
  const { state } = useProto()
  const search = useSearchParams()
  const [league, setLeague] = useState("todas")
  const [status, setStatus] = useState<PaymentStatus | "todos">((search.get("estado") as PaymentStatus) ?? "todos")
  const [teamId, setTeamId] = useState<string | null>(null)
  const teamIds = new Set(Object.values(state.teams).filter((t) => league === "todas" || t.leagueId === league).map((t) => t.id))
  const pays = state.payments.filter((p) => teamIds.has(p.teamId))
  const sum = (s: PaymentStatus) => pays.filter((p) => p.status === s).reduce((n, p) => n + p.amount, 0)
  const byTeam = [...teamIds]
    .map((id) => {
      const mine = pays.filter((p) => p.teamId === id)
      return { team: state.teams[id]!, owed: mine.filter((p) => p.status !== "pagado").reduce((n, p) => n + p.amount, 0), overdue: mine.some((p) => p.status === "vencido"), paid: mine.filter((p) => p.status === "pagado").reduce((n, p) => n + p.amount, 0) }
    })
    .filter((r) => status === "todos" || (status === "vencido" ? r.overdue : status === "pendiente" ? r.owed > 0 : r.owed === 0))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.owed - a.owed)

  if (!state.config.modules.pagos) {
    return (
      <RequireAuth roles={["admin"]}>
        <EmptyState icon={BanknoteIcon} title="El módulo de pagos está apagado" description="Actívalo en Configuración, paquete Premium." action={<Button render={<Link href="/admin/configuracion?tab=paquete" />} nativeButton={false}>Ir a configuración</Button>} />
      </RequireAuth>
    )
  }

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Pagos" description="Inscripciones, arbitrajes y multas por equipo." back={{ href: "/admin", label: "Administrar" }} />
      <div className="space-y-6">
        <LeagueFilter value={league} onChange={setLeague} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Cobrado" value={mxn.format(sum("pagado"))} icon={BanknoteIcon} tone="brand" />
          <StatTile label="Por cobrar" value={mxn.format(sum("pendiente"))} note={plural(pays.filter((p) => p.status === "pendiente").length, "cargo", "cargos")} />
          <StatTile label="Vencido" value={mxn.format(sum("vencido"))} note={plural(pays.filter((p) => p.status === "vencido").length, "cargo", "cargos")} tone={sum("vencido") ? "alert" : "default"} />
          <StatTile label="Equipos al corriente" value={`${byTeam.filter((r) => r.owed === 0).length}/${teamIds.size}`} />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["todos", "vencido", "pendiente", "pagado"] as const).map((s) => (
            <Button key={s} size="sm" variant={status === s ? "default" : "outline"} onClick={() => setStatus(s)}>
              {s === "todos" ? "Todos" : s === "pagado" ? "Al corriente" : s === "pendiente" ? "Con saldo" : "Vencidos"}
            </Button>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,26rem)]">
          <ul className="divide-y self-start overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            {byTeam.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Ningún equipo en este filtro.</li>}
            {byTeam.map((r) => (
              <li key={r.team.id}>
                <button type="button" aria-pressed={teamId === r.team.id} onClick={() => setTeamId(r.team.id)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50", teamId === r.team.id && "bg-muted")}>
                  <span className="min-w-0 flex-1">
                    <TeamBadge team={r.team} size="sm" />
                  </span>
                  {r.overdue && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">Vencido</span>}
                  <span className={cn("w-24 text-right text-sm font-semibold tabular-nums", r.owed ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}>{r.owed ? mxn.format(r.owed) : "Al corriente"}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="lg:sticky lg:top-20 lg:self-start">
            {teamId ? <TeamAccount teamId={teamId} manage /> : <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Elige un equipo para ver su estado de cuenta y registrar pagos.</p>}
          </div>
        </div>
      </div>
    </RequireAuth>
  )
}
