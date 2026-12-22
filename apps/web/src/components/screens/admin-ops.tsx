"use client"

import Link from "next/link"
import { useState } from "react"
import { BanknoteIcon, GavelIcon, PencilIcon, PlusIcon, SearchIcon, ShieldOffIcon } from "lucide-react"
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
import { api } from "@/lib/api/client"
import { money, useAct, useApi, useInstance } from "@/lib/api/hooks"
import type { Account, League, Page, PaymentSummary, SanctionRow, TeamDetail, UserRow } from "@/lib/api/types"
import { Chips, Empty, formatDate, timeAgo, useNow } from "./common"
import { Query, RequireAuth, ScreenHeader } from "./shell"

/** Temporadas abiertas (una por liga) para filtrar disciplina y pagos. */
function useSeasonFilter() {
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  // Temporadas en juego primero; después las cerradas (historial de cobros y sanciones)
  const seasons = [
    ...(leagues.data ?? []).filter((l) => l.currentSeason).map((l) => ({ id: l.currentSeason!.id, label: `${l.name} · ${l.currentSeason!.name}` })),
    ...(leagues.data ?? []).filter((l) => l.lastClosedSeason).map((l) => ({ id: l.lastClosedSeason!.id, label: `${l.name} · ${l.lastClosedSeason!.name} (cerrada)` })),
  ]
  const [picked, setPicked] = useState<string | null>(null)
  const seasonId = picked ?? seasons[0]?.id ?? null
  return { seasons, seasonId, setSeasonId: setPicked, loading: leagues.isLoading }
}

// ---------------------------------------------------------------- equipos

type TeamRow = { id: string; name: string; short: string; primaryColor: string; secondaryColor: string }

function EditTeam({ teamId, onClose }: { teamId: string; onClose: () => void }) {
  const act = useAct()
  const q = useApi<TeamDetail>(["team", teamId], `/teams/${teamId}`)
  const users = useApi<Page<UserRow>>(["users", "all"], "/users?limit=100")
  const [form, setForm] = useState<{ name: string; short: string; primaryColor: string; secondaryColor: string } | null>(null)
  const [coach, setCoach] = useState("")
  const t = q.data
  const f = form ?? (t ? { name: t.name, short: t.short, primaryColor: t.primaryColor, secondaryColor: t.secondaryColor } : null)
  const currentDt = t?.staff.find((x) => x.role === "dt")
  const options = (users.data?.items ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))
  const inv = [["team", teamId], ["teams"]]
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Editar equipo</SheetTitle>
          <SheetDescription>El nombre y los colores se ven en tablas, calendario y credenciales.</SheetDescription>
        </SheetHeader>
        {f && t && (
          <div className="space-y-4 px-4">
            <div className="flex justify-center">
              <Crest initials={f.short || "?"} primary={f.primaryColor} secondary={f.secondaryColor} className="size-24" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-name">Nombre</Label>
              <Input id="et-name" value={f.name} onChange={(e) => setForm({ ...f, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="et-short">Siglas</Label>
                <Input id="et-short" maxLength={4} value={f.short} onChange={(e) => setForm({ ...f, short: e.target.value.toUpperCase() })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="et-p">Color 1</Label>
                <Input id="et-p" type="color" value={f.primaryColor} onChange={(e) => setForm({ ...f, primaryColor: e.target.value })} className="h-9 p-1" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="et-s">Color 2</Label>
                <Input id="et-s" type="color" value={f.secondaryColor} onChange={(e) => setForm({ ...f, secondaryColor: e.target.value })} className="h-9 p-1" />
              </div>
            </div>
            <Button className="w-full" variant="outline" onClick={() => act(() => api(`/teams/${teamId}`, { method: "PATCH", body: f }), { success: "Equipo actualizado", invalidate: inv })}>
              Guardar datos
            </Button>
            <div className="space-y-1.5 border-t pt-4">
              <Label>Director técnico</Label>
              <p className="text-sm text-muted-foreground">Actual: {currentDt?.name ?? "sin asignar"}</p>
              <Select items={options} value={coach} onValueChange={(v) => v && setCoach(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Elige una cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <Button size="sm" disabled={!coach} onClick={() => act(() => api(`/teams/${teamId}/staff`, { method: "PUT", body: { userId: coach, role: "dt" } }), { success: "DT asignado", invalidate: inv })}>
                  Asignar DT
                </Button>
                {currentDt && (
                  <Button size="sm" variant="ghost" onClick={() => act(() => api(`/teams/${teamId}/staff/${currentDt.userId}`, { method: "DELETE" }), { success: "DT retirado", invalidate: inv })}>
                    Quitar DT
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                ¿No tiene cuenta?{" "}
                <Link href="/admin/usuarios?invitar=dt" className="text-brand hover:underline">
                  Invítalo como DT
                </Link>
              </p>
            </div>
          </div>
        )}
        <SheetFooter>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export function TeamsAdminScreen() {
  const q = useApi<TeamRow[]>(["teams"], "/teams")
  const [search, setSearch] = useState("")
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Equipos" description="Datos, colores y DT. Los equipos conservan su identidad entre temporadas." back={{ href: "/admin", label: "Administrar" }} />
      <div className="space-y-4">
        <div className="relative max-w-sm">
          <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input placeholder="Buscar equipo" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" aria-label="Buscar equipo" />
        </div>
        <Query q={q}>
          {(teams) => {
            const list = teams.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))
            return list.length === 0 ? (
              <Empty>Sin equipos. Se crean al inscribirlos en una temporada.</Empty>
            ) : (
              <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
                {list.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <Link href={`/equipos/${t.id}`} className="min-w-0 flex-1">
                      <TeamBadge team={{ id: t.id, name: t.name, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor }} size="md" />
                    </Link>
                    <Button variant="outline" size="sm" onClick={() => setEditing(t.id)}>
                      <PencilIcon /> Editar
                    </Button>
                  </li>
                ))}
              </ul>
            )
          }}
        </Query>
      </div>
      {editing && <EditTeam teamId={editing} onClose={() => setEditing(null)} />}
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- disciplina

function SanctionSheet({ seasonId, open, onOpenChange }: { seasonId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const act = useAct()
  const [q, setQ] = useState("")
  const [pick, setPick] = useState<{ id: string; name: string } | null>(null)
  const [games, setGames] = useState(1)
  const [reason, setReason] = useState("")
  const found = useApi<{ id: string; name: string; teams: string[] }[]>(["players", q, seasonId], open && q.trim().length >= 2 ? `/players?q=${encodeURIComponent(q.trim())}&seasonId=${seasonId}` : null)
  const close = () => {
    onOpenChange(false)
    setQ("")
    setPick(null)
    setReason("")
    setGames(1)
  }
  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Nueva sanción</SheetTitle>
          <SheetDescription>El jugador no aparece como elegible en el pase de lista mientras cumpla la sanción.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          {pick ? (
            <div className="flex items-center justify-between rounded-xl bg-muted p-3">
              <span className="font-semibold">{pick.name}</span>
              <Button variant="ghost" size="sm" onClick={() => setPick(null)}>
                Cambiar
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="sn-q">Jugador</Label>
              <Input id="sn-q" autoFocus placeholder="Escribe su nombre" value={q} onChange={(e) => setQ(e.target.value)} />
              <ul className="space-y-1">
                {(found.data ?? []).map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setPick(p)} className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
                      {p.name} <span className="text-muted-foreground">· {p.teams.join(", ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="sn-games">Partidos de suspensión</Label>
            <Input id="sn-games" type="number" min={1} max={50} value={games} onChange={(e) => setGames(Math.max(1, Number(e.target.value) || 1))} className="w-24" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sn-reason">Motivo</Label>
            <Textarea id="sn-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Agresión al árbitro reportada en la cédula" />
          </div>
        </div>
        <SheetFooter>
          <Button disabled={!pick || reason.trim().length < 5} onClick={async () => (await act(() => api("/sanctions", { body: { seasonId, playerId: pick!.id, games, reason } }), { success: "Sanción registrada. Avisamos al DT.", invalidate: [["sanctions"]] })) && close()}>
            <GavelIcon /> Aplicar sanción
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export function DisciplineScreen() {
  const act = useAct()
  const now = useNow(60_000)
  const { seasons, seasonId, setSeasonId } = useSeasonFilter()
  const [open, setOpen] = useState(false)
  const q = useApi<SanctionRow[]>(["sanctions", seasonId], seasonId ? `/seasons/${seasonId}/sanctions` : null)
  const kind = { roja: "Roja", doble_amarilla: "Doble amarilla", amarillas: "Amarillas", manual: "Manual" }
  const Row = ({ s }: { s: SanctionRow }) => {
    const active = s.remaining > 0 && !s.liftedAt
    return (
      <li className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", s.kind === "roja" || s.kind === "doble_amarilla" ? "bg-red-600 text-white" : s.kind === "amarillas" ? "bg-yellow-400 text-black" : "bg-muted")}>{kind[s.kind]}</span>
        <span className="min-w-48 flex-1">
          {s.playerId ? (
            <Link href={`/jugadores/${s.playerId}`} className="font-medium hover:underline">
              {s.player}
            </Link>
          ) : (
            <span className="font-medium">{s.team}</span>
          )}
          <span className="block text-xs text-muted-foreground">
            {s.team} · {s.reason} · {now ? timeAgo(s.createdAt, now) : ""}
          </span>
        </span>
        <span className="text-sm tabular-nums">{s.liftedAt ? "Levantada" : active ? `Faltan ${s.remaining} de ${s.games}` : "Cumplida"}</span>
        {active && (
          <Button variant="outline" size="sm" onClick={() => act(() => api(`/sanctions/${s.id}/lift`, { body: { reason: "Levantada por el administrador" } }), { success: `Sanción de ${s.player} levantada`, invalidate: [["sanctions"]] })}>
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
        description="Suspensiones automáticas por roja y amarillas acumuladas, y sanciones manuales."
        back={{ href: "/admin", label: "Administrar" }}
        actions={
          seasonId && (
            <Button onClick={() => setOpen(true)}>
              <PlusIcon /> Nueva sanción
            </Button>
          )
        }
      />
      {seasonId ? (
        <div className="space-y-6">
          {seasons.length > 1 && <Chips options={seasons} value={seasonId} onChange={setSeasonId} label="Temporada" />}
          <Query q={q}>
            {(rows) => {
              const active = rows.filter((s) => s.remaining > 0 && !s.liftedAt)
              const history = rows.filter((s) => !(s.remaining > 0 && !s.liftedAt))
              return (
                <>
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
                </>
              )
            }}
          </Query>
          <SanctionSheet seasonId={seasonId} open={open} onOpenChange={setOpen} />
        </div>
      ) : (
        <Empty>No hay temporadas abiertas.</Empty>
      )}
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- pagos

function TeamAccountPanel({ seasonTeamId, team }: { seasonTeamId: string; team: string }) {
  const act = useAct()
  const q = useApi<Account>(["account", seasonTeamId], `/season-teams/${seasonTeamId}/account`)
  const [paying, setPaying] = useState<string | null>(null)
  const [method, setMethod] = useState<"efectivo" | "transferencia" | "tarjeta">("efectivo")
  const [charge, setCharge] = useState({ open: false, description: "", amount: "", concept: "otro" as "multa" | "otro" })
  const inv = [["account"], ["payments-summary"]]
  return (
    <Query q={q}>
      {(a) => (
        <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          <header className="flex items-end justify-between gap-3 border-b p-4">
            <h3 className="font-display text-2xl leading-none font-extrabold">{team}</h3>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Saldo pendiente</p>
              <p className={cn("font-display text-3xl leading-none font-black tabular-nums", a.owed > 0 && "text-red-700 dark:text-red-400")}>{money(a.owed)}</p>
            </div>
          </header>
          <ul className="divide-y">
            {a.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate">{i.description}</span>
                  <span className="text-xs text-muted-foreground">
                    {i.dueDate ? `Vence ${formatDate(i.dueDate, { day: "numeric", month: "short" })}` : ""} {i.method ? `· ${i.method}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-right">
                    <span className="block font-medium tabular-nums">{money(i.amount)}</span>
                    <span className={cn("text-xs font-medium", { pagado: "text-emerald-700 dark:text-emerald-400", pendiente: "text-amber-700 dark:text-amber-400", vencido: "text-red-700 dark:text-red-400", cancelado: "text-muted-foreground" }[i.status])}>{{ pagado: "Pagado", pendiente: "Pendiente", vencido: "Vencido", cancelado: "Cancelado" }[i.status]}</span>
                  </span>
                  {(i.status === "pendiente" || i.status === "vencido") && (
                    <Button size="sm" variant="outline" onClick={() => setPaying(i.id)}>
                      Cobrar
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <footer className="space-y-3 border-t p-4">
            {paying && (
              <div className="space-y-2 rounded-xl bg-muted/60 p-3">
                <div className="flex flex-wrap gap-1">
                  {(["efectivo", "transferencia", "tarjeta"] as const).map((m) => (
                    <Button key={m} size="sm" variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
                      {m[0]!.toUpperCase() + m.slice(1)}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPaying(null)}>
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={async () => (await act(() => api(`/payments/${paying}/pay`, { body: { method } }), { success: "Pago registrado", invalidate: inv })) && setPaying(null)}>
                    Confirmar pago
                  </Button>
                  <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={async () => (await act(() => api(`/payments/${paying}/cancel`, { body: { reason: "Cancelado por el administrador" } }), { success: "Cargo cancelado", invalidate: inv })) !== undefined && setPaying(null)}>
                    Cancelar cargo
                  </Button>
                </div>
              </div>
            )}
            {charge.open ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_7rem_auto]">
                <Input placeholder="Concepto (p. ej. Multa por no presentarse)" value={charge.description} onChange={(e) => setCharge({ ...charge, description: e.target.value })} aria-label="Concepto" />
                <Input type="number" min={1} placeholder="$" value={charge.amount} onChange={(e) => setCharge({ ...charge, amount: e.target.value })} aria-label="Monto en pesos" />
                <Button
                  disabled={charge.description.trim().length < 3 || !(Number(charge.amount) > 0)}
                  onClick={async () => (await act(() => api("/payments", { body: { seasonTeamId, concept: charge.concept, description: charge.description.trim(), amount: Math.round(Number(charge.amount) * 100) } }), { success: "Cargo agregado", invalidate: inv })) && setCharge({ open: false, description: "", amount: "", concept: "otro" })}
                >
                  Agregar
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setCharge({ ...charge, open: true })}>
                <PlusIcon /> Nuevo cargo
              </Button>
            )}
          </footer>
        </section>
      )}
    </Query>
  )
}

export function PaymentsScreen() {
  const { data: inst } = useInstance()
  const { seasons, seasonId, setSeasonId } = useSeasonFilter()
  const [status, setStatus] = useState<"todos" | "vencido" | "saldo" | "corriente">("todos")
  const [team, setTeam] = useState<{ id: string; name: string } | null>(null)
  const q = useApi<PaymentSummary>(["payments-summary", seasonId], seasonId ? `/seasons/${seasonId}/payments/summary` : null)
  if (inst?.setupDone && !inst.modules.pagos) {
    return (
      <RequireAuth roles={["admin"]}>
        <EmptyState icon={BanknoteIcon} title="El módulo de pagos está apagado" description="Actívalo en Configuración." action={<Button render={<Link href="/admin/configuracion?tab=modulos" />} nativeButton={false}>Ir a configuración</Button>} />
      </RequireAuth>
    )
  }
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Pagos" description="Inscripciones, arbitrajes y multas por equipo." back={{ href: "/admin", label: "Administrar" }} />
      {!seasonId ? (
        <Empty>No hay temporadas abiertas.</Empty>
      ) : (
        <div className="space-y-6">
          {seasons.length > 1 && <Chips options={seasons} value={seasonId} onChange={(v) => (setSeasonId(v), setTeam(null))} label="Temporada" />}
          <Query q={q}>
            {(s) => {
              const rows = s.teams.filter((t) => status === "todos" || (status === "vencido" ? t.overdue : status === "saldo" ? t.owed > 0 : t.owed === 0))
              return (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatTile label="Cobrado" value={money(s.paid)} icon={BanknoteIcon} tone="brand" />
                    <StatTile label="Por cobrar" value={money(s.pending)} />
                    <StatTile label="Vencido" value={money(s.overdue)} tone={s.overdue ? "alert" : "default"} />
                    <StatTile label="Al corriente" value={`${s.teams.filter((t) => t.owed === 0).length}/${s.teams.length}`} />
                  </div>
                  <Chips
                    options={[
                      { id: "todos", label: "Todos" },
                      { id: "vencido", label: "Vencidos" },
                      { id: "saldo", label: "Con saldo" },
                      { id: "corriente", label: "Al corriente" },
                    ]}
                    value={status}
                    onChange={setStatus}
                    label="Estado"
                  />
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(0,26rem)]">
                    <ul className="divide-y self-start overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
                      {rows.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Ningún equipo en este filtro.</li>}
                      {rows.map((r) => (
                        <li key={r.seasonTeamId}>
                          <button type="button" aria-pressed={team?.id === r.seasonTeamId} onClick={() => setTeam({ id: r.seasonTeamId, name: r.team })} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50", team?.id === r.seasonTeamId && "bg-muted")}>
                            <span className="min-w-0 flex-1 font-medium">{r.team}</span>
                            {r.overdue && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">Vencido</span>}
                            <span className={cn("w-24 text-right text-sm font-semibold tabular-nums", r.owed ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}>{r.owed ? money(r.owed) : "Al corriente"}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="lg:sticky lg:top-20 lg:self-start">{team ? <TeamAccountPanel key={team.id} seasonTeamId={team.id} team={team.name} /> : <Empty>Elige un equipo para ver su estado de cuenta y registrar pagos.</Empty>}</div>
                  </div>
                </>
              )
            }}
          </Query>
        </div>
      )}
    </RequireAuth>
  )
}
