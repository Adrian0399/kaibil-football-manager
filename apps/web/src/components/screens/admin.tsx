"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import {
  BanknoteIcon,
  CheckIcon,
  CircleIcon,
  ClipboardListIcon,
  GavelIcon,
  HistoryIcon,
  MapPinIcon,
  PaletteIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShirtIcon,
  TrophyIcon,
  UserPlusIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { brands } from "@/components/sport/brand/brand-switcher"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { PlayerStatusBadge } from "@/components/sport/players/player-status"
import { inviteCode } from "@/lib/proto/seed"
import { timeAgo, whoName } from "@/lib/proto/selectors"
import { stamp, useNow, useProto } from "@/lib/proto/store"
import { ROLE_LABELS, type InstanceConfig, type InviteRec, type ModuleId, type PackageId, type UserRec, type UserRole } from "@/lib/proto/types"
import { UrlTabs } from "./common"
import { RequireAuth, ScreenHeader } from "./shell"

const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

// ---------------------------------------------------------------- primeros pasos

/** Lista de primeros pasos para una instancia nueva. Desaparece cuando todo está hecho. */
export function Onboarding() {
  const { state } = useProto()
  const steps = [
    { done: state.venues.length > 0, label: "Da de alta tu sede y canchas", href: "/sedes" },
    { done: state.users.some((u) => u.roles.includes("arbitro")), label: "Invita a tus árbitros", href: "/admin/usuarios?invitar=arbitro" },
    { done: state.leagues.length > 0, label: "Crea tu primera liga y su calendario", href: "/admin/nueva-liga" },
    { done: Object.values(state.teams).some((t) => t.coachId), label: "Asigna un DT a cada equipo", href: "/admin/equipos" },
  ]
  if (steps.every((s) => s.done)) return null
  const n = steps.filter((s) => s.done).length
  return (
    <section className="space-y-3 rounded-2xl bg-brand-soft p-5 ring-1 ring-brand/30">
      <div className="flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold">Primeros pasos</h2>
        <span className="text-sm text-muted-foreground">
          {n} de {steps.length}
        </span>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className={cn("flex items-center gap-2 rounded-xl bg-card px-3 py-2.5 text-sm ring-1 ring-foreground/10 hover:ring-brand", s.done && "text-muted-foreground line-through")}>
              {s.done ? <CheckIcon className="size-4 text-emerald-600" /> : <CircleIcon className="size-4 text-brand" />}
              {s.label}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ---------------------------------------------------------------- panel de administración

export function AdminHubScreen() {
  const { state } = useProto()
  const pendingPlayers = Object.values(state.players).filter((p) => p.status === "pendiente").length
  const suspended = state.sanctions.filter((s) => s.active).length
  const owed = state.payments.filter((p) => p.status !== "pagado").reduce((n, p) => n + p.amount, 0)
  const items: { href: string; title: string; note: string; icon: LucideIcon; show?: boolean }[] = [
    { href: "/ligas", title: "Ligas y temporadas", note: `${state.leagues.length} activas`, icon: TrophyIcon },
    { href: "/sedes", title: "Sedes y canchas", note: `${state.venues.length} sedes, ${state.venues.reduce((n, v) => n + v.fields.length, 0)} canchas`, icon: MapPinIcon },
    { href: "/admin/equipos", title: "Equipos", note: `${Object.keys(state.teams).length} equipos`, icon: ShirtIcon },
    { href: "/admin/usuarios", title: "Usuarios y roles", note: pendingPlayers ? `${pendingPlayers} por validar` : `${state.users.length} cuentas`, icon: UsersIcon },
    { href: "/admin/disciplina", title: "Disciplina", note: `${suspended} sanciones activas`, icon: GavelIcon },
    { href: "/admin/pagos", title: "Pagos", note: `${mxn.format(owed)} por cobrar`, icon: BanknoteIcon, show: state.config.modules.pagos },
    { href: "/admin/bitacora", title: "Bitácora", note: "Quién cambió qué", icon: HistoryIcon },
    { href: "/admin/configuracion", title: "Configuración", note: "Marca, paquete y cuotas", icon: PaletteIcon },
  ]
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Administrar" description={state.config.name} />
      <div className="space-y-6">
        <Onboarding />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items
            .filter((i) => i.show !== false)
            .map(({ href, title, note, icon: Icon }) => (
              <Link key={href} href={href} className="flex items-start gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                <Icon className="mt-0.5 size-6 shrink-0 text-brand" />
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="text-sm text-muted-foreground">{note}</span>
                </span>
              </Link>
            ))}
        </div>
      </div>
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- usuarios

const userRoles: UserRole[] = ["admin", "arbitro", "dt", "jugador"]

function InviteUserSheet({ open, onOpenChange, initialRole }: { open: boolean; onOpenChange: (o: boolean) => void; initialRole: UserRole }) {
  const { state, dispatch } = useProto()
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [role, setRole] = useState<UserRole>(initialRole)
  const [teamId, setTeamId] = useState("")
  const [sent, setSent] = useState<InviteRec | null>(null)
  const teams = Object.values(state.teams).map((t) => ({ value: t.id, label: `${t.name} (${state.leagues.find((l) => l.id === t.leagueId)?.name})` }))
  const needsTeam = role === "dt"
  const valid = name.trim().length >= 3 && contact.trim().length >= 6 && (!needsTeam || teamId) && role !== "jugador"

  const close = () => {
    onOpenChange(false)
    setName("")
    setContact("")
    setTeamId("")
    setSent(null)
  }

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Invitar usuario</SheetTitle>
          <SheetDescription>Recibe un código por WhatsApp o correo para crear su cuenta. Los jugadores los invita su DT desde el plantel.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          {sent ? (
            <div className="space-y-3 rounded-xl bg-brand-soft p-4 ring-1 ring-brand/30">
              <p className="font-semibold">Invitación enviada a {sent.name}</p>
              <p className="font-display text-center text-4xl font-black tracking-widest">{sent.code}</p>
              <p className="text-center text-sm text-muted-foreground">Se registra en /registro con este código.</p>
              <Button className="w-full" onClick={close}>
                Listo
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label>Rol</Label>
                <div className="grid grid-cols-3 gap-1">
                  {(["admin", "arbitro", "dt"] as const).map((r) => (
                    <Button key={r} size="sm" variant={role === r ? "default" : "outline"} onClick={() => setRole(r)}>
                      {ROLE_LABELS[r]}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iu-name">Nombre</Label>
                <Input id="iu-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="iu-contact">WhatsApp o correo</Label>
                <Input id="iu-contact" value={contact} onChange={(e) => setContact(e.target.value)} />
              </div>
              {needsTeam && (
                <div className="space-y-1.5">
                  <Label>Equipo que dirige</Label>
                  <Select items={teams} value={teamId} onValueChange={(v) => v && setTeamId(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Elige un equipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}
        </div>
        {!sent && (
          <SheetFooter>
            <Button
              disabled={!valid}
              onClick={() => {
                const invite: InviteRec = {
                  code: inviteCode(state.config.short || "KF"),
                  name: name.trim(),
                  contact: contact.trim(),
                  role,
                  teamId: needsTeam ? teamId : undefined,
                  createdAt: stamp(),
                  createdBy: whoName(state),
                }
                dispatch({ type: "createInvite", invite, at: stamp() })
                setSent(invite)
              }}
            >
              <UserPlusIcon /> Enviar invitación
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}

function UserRow({ u }: { u: UserRec }) {
  const { state, dispatch } = useProto()
  const isMe = u.id === state.userId
  const teams = u.teamIds.map((id) => state.teams[id]?.name).filter(Boolean)
  const toggleRole = (r: UserRole) => {
    const roles = u.roles.includes(r) ? u.roles.filter((x) => x !== r) : [...u.roles, r]
    if (!roles.length) return toast.error("Cada cuenta necesita al menos un rol")
    dispatch({ type: "updateUser", userId: u.id, patch: { roles }, at: stamp(), who: whoName(state), log: `${u.roles.includes(r) ? "quitó" : "dio"} el rol ${ROLE_LABELS[r].toLowerCase()} a` })
  }
  return (
    <TableRow className={cn(!u.active && "opacity-50")}>
      <TableCell>
        <p className="font-medium">{u.name}</p>
        <p className="text-xs text-muted-foreground">
          {u.email} · {u.phone}
        </p>
        {teams.length > 0 && <p className="text-xs text-muted-foreground">DT de {teams.join(", ")}</p>}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {userRoles.map((r) => {
            const on = u.roles.includes(r)
            const locked = (r === "jugador" && !u.playerId) || (r === "dt" && !u.teamIds.length) || (isMe && r === "admin")
            return (
              <button
                key={r}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() => toggleRole(r)}
                title={locked ? (r === "admin" ? "No puedes quitarte el rol de administrador" : r === "dt" ? "Asígnale un equipo desde Equipos" : "Se vuelve jugador al aceptar una invitación de un DT") : undefined}
                className={cn("rounded-full px-2 py-0.5 text-xs font-medium", on ? "bg-foreground text-background" : "ring-1 ring-foreground/15", locked && "cursor-not-allowed")}
              >
                {ROLE_LABELS[r]}
              </button>
            )
          })}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Switch
          checked={u.active}
          disabled={isMe}
          aria-label={u.active ? "Desactivar cuenta" : "Activar cuenta"}
          onCheckedChange={(v) => dispatch({ type: "updateUser", userId: u.id, patch: { active: v }, at: stamp(), who: whoName(state), log: v ? "reactivó la cuenta de" : "desactivó la cuenta de" })}
        />
      </TableCell>
    </TableRow>
  )
}

export function UsersScreen() {
  const { state, dispatch } = useProto()
  const search = useSearchParams()
  const router = useRouter()
  const now = useNow(60_000)
  const tab = search.get("tab") ?? "cuentas"
  const [q, setQ] = useState("")
  const [roleFilter, setRoleFilter] = useState<UserRole | "todos">("todos")
  const invitar = search.get("invitar")
  const [inviteOpen, setInviteOpen] = useState(!!invitar)
  const pending = Object.values(state.players).filter((p) => p.status === "pendiente")
  const users = state.users
    .filter((u) => roleFilter === "todos" || u.roles.includes(roleFilter))
    .filter((u) => !q || `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
  const tabs = [
    { id: "cuentas", label: `Cuentas (${state.users.length})` },
    { id: "validar", label: `Por validar (${pending.length})` },
    { id: "invitaciones", label: `Invitaciones (${state.invites.filter((i) => !i.usedBy).length})` },
  ]

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader
        title="Usuarios"
        description="Cuentas, roles y registros por validar."
        back={{ href: "/admin", label: "Administrar" }}
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlusIcon /> Invitar usuario
          </Button>
        }
      />
      <div className="space-y-4">
        <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/admin/usuarios?tab=${t}`, { scroll: false })} />

        {tab === "cuentas" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56 flex-1">
                <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input placeholder="Buscar por nombre, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" aria-label="Buscar usuarios" />
              </div>
              <div className="flex flex-wrap gap-1">
                {(["todos", ...userRoles] as const).map((r) => (
                  <Button key={r} size="sm" variant={roleFilter === r ? "default" : "outline"} onClick={() => setRoleFilter(r)}>
                    {r === "todos" ? "Todos" : ROLE_LABELS[r]}
                  </Button>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead className="text-right">Activo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <UserRow key={u.id} u={u} />
                  ))}
                </TableBody>
              </Table>
              {users.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nadie coincide con la búsqueda.</p>}
            </div>
          </>
        )}

        {tab === "validar" &&
          (pending.length === 0 ? (
            <EmptyState icon={ShieldCheckIcon} title="Nada por validar" description="Cuando un DT invite a un jugador nuevo, aparecerá aquí para revisar su foto e identificación." />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {pending.map((p) => {
                const team = Object.values(state.teams).find((t) => t.playerIds.includes(p.id))
                const account = state.users.find((u) => u.playerId === p.id)
                return (
                  <li key={p.id} className="flex gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                    <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-xs text-muted-foreground">
                      {/* eslint-disable-next-line @next/next/no-img-element -- foto local */}
                      {p.photo ? <img src={p.photo} alt={`Foto de ${p.name}`} className="size-full object-cover" /> : "Sin foto"}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {team?.name} · #{p.number} · Nac. {p.birthDate}
                      </p>
                      <div className="flex items-center gap-2">
                        <PlayerStatusBadge status={p.status} />
                        <span className="text-xs text-muted-foreground">{account ? "Ya creó su cuenta" : "Aún no crea su cuenta"}</span>
                      </div>
                      <Button
                        size="sm"
                        className="mt-1"
                        disabled={!account}
                        onClick={() => {
                          dispatch({ type: "validatePlayer", playerId: p.id, at: stamp(), who: whoName(state) })
                          toast.success(`${p.name} ya puede jugar`)
                        }}
                      >
                        <ShieldCheckIcon /> Validar registro
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          ))}

        {tab === "invitaciones" && (
          <div className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Invitado</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.invites.map((i) => (
                  <TableRow key={i.code}>
                    <TableCell className="font-display text-lg font-bold">{i.code}</TableCell>
                    <TableCell>
                      <p>{i.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.contact} · por {i.createdBy}, {now ? timeAgo(i.createdAt, now) : ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      {ROLE_LABELS[i.role]}
                      {i.teamId && <span className="block text-xs text-muted-foreground">{state.teams[i.teamId]?.name}</span>}
                    </TableCell>
                    <TableCell>{i.usedBy ? <span className="text-emerald-700 dark:text-emerald-400">Aceptada</span> : <span className="text-amber-700 dark:text-amber-400">Pendiente</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {state.invites.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Sin invitaciones.</p>}
          </div>
        )}
      </div>
      <InviteUserSheet open={inviteOpen} onOpenChange={setInviteOpen} initialRole="arbitro" />
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- bitácora

export function AuditScreen() {
  const { state } = useProto()
  const now = useNow(60_000)
  const [q, setQ] = useState("")
  const [who, setWho] = useState("todos")
  const people = [...new Set(state.activity.map((a) => a.who))].sort()
  const items = state.activity
    .filter((a) => who === "todos" || a.who === who)
    .filter((a) => !q || `${a.action} ${a.detail}`.toLowerCase().includes(q.toLowerCase()))
  const options = [{ value: "todos", label: "Todas las personas" }, ...people.map((p) => ({ value: p, label: p }))]

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Bitácora" description="Toda acción sensible queda registrada: quién, cuándo y qué cambió." back={{ href: "/admin", label: "Administrar" }} />
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input placeholder="Buscar en la bitácora" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" aria-label="Buscar en la bitácora" />
          </div>
          <Select items={options} value={who} onValueChange={(v) => v && setWho(v)}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {items.length === 0 ? (
          <EmptyState icon={ClipboardListIcon} title="Sin registros" description="Aquí aparecerán los cambios de resultados, sanciones, pagos y usuarios." />
        ) : (
          <ol className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            {items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 text-sm">
                <span className="w-36 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {new Date(a.at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })} {new Date(a.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                  {now ? <span className="block">{timeAgo(a.at, now)}</span> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <strong>{a.who}</strong> {a.action}
                  {a.detail && <span className="block text-muted-foreground">{a.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- configuración

const packages: { id: PackageId; name: string; price: string; modules: ModuleId[]; text: string }[] = [
  { id: "basico", name: "Básico", price: "$690/mes", modules: [], text: "Calendario, resultados y tablas." },
  { id: "pro", name: "Pro", price: "$1,290/mes", modules: ["envivo", "liguilla", "estadisticas"], text: "Más partido en vivo, app de árbitro, liguilla y estadísticas." },
  { id: "premium", name: "Premium", price: "$1,990/mes", modules: ["envivo", "liguilla", "estadisticas", "pagos"], text: "Más cobros, reportes, dominio propio y soporte prioritario." },
]
const moduleLabels: Record<ModuleId, { label: string; text: string }> = {
  envivo: { label: "Partido en vivo", text: "Cronómetro, eventos minuto a minuto y página En vivo." },
  liguilla: { label: "Liguilla", text: "Cuadro de eliminación, campeón y salón de la fama." },
  estadisticas: { label: "Estadísticas", text: "Goleo, tarjetas y números por jugador." },
  pagos: { label: "Pagos", text: "Inscripciones, arbitrajes, multas y estado de cuenta." },
}

export function SettingsScreen() {
  const { state, dispatch } = useProto()
  const search = useSearchParams()
  const router = useRouter()
  const tab = search.get("tab") ?? "marca"
  const [c, setC] = useState<InstanceConfig>(state.config)
  const dirty = JSON.stringify(c) !== JSON.stringify(state.config)
  const set = <K extends keyof InstanceConfig>(k: K, v: InstanceConfig[K]) => setC((p) => ({ ...p, [k]: v }))
  const tabs = [
    { id: "marca", label: "Marca y contacto" },
    { id: "paquete", label: "Paquete y módulos" },
    { id: "cuotas", label: "Cuotas" },
  ]

  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader
        title="Configuración"
        description="Lo que cambia entre dueños sin tocar el código."
        back={{ href: "/admin", label: "Administrar" }}
        actions={
          <Button
            disabled={!dirty}
            onClick={() => {
              dispatch({ type: "updateConfig", config: c, at: stamp(), who: whoName(state) })
              toast.success("Configuración guardada")
            }}
          >
            Guardar cambios
          </Button>
        }
      />
      <div className="space-y-6">
        <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/admin/configuracion?tab=${t}`, { scroll: false })} />

        {tab === "marca" && (
          <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="grid gap-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cf-name">Nombre comercial</Label>
                <Input id="cf-name" value={c.name} onChange={(e) => set("name", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-short">Siglas</Label>
                <Input id="cf-short" maxLength={3} value={c.short} onChange={(e) => set("short", e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-city">Ciudad</Label>
                <Input id="cf-city" value={c.city} onChange={(e) => set("city", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-mail">Correo de contacto</Label>
                <Input id="cf-mail" type="email" value={c.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-phone">Teléfono / WhatsApp</Label>
                <Input id="cf-phone" value={c.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-tz">Zona horaria</Label>
                <Input id="cf-tz" value={c.timezone} onChange={(e) => set("timezone", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cf-cur">Moneda</Label>
                <Input id="cf-cur" value={c.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Color</Label>
                <div className="flex flex-wrap gap-2">
                  {brands.map((b) => (
                    <button key={b.id} type="button" aria-pressed={c.brand === b.id} onClick={() => set("brand", b.id)} className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", c.brand === b.id ? "ring-2 ring-foreground" : "ring-foreground/15")}>
                      <span className="size-5 rounded-full" style={{ backgroundColor: b.swatch }} /> {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div data-brand={c.brand} className="space-y-3 self-start rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
              <p className="text-sm text-muted-foreground">Vista previa</p>
              <div className="flex items-center gap-2 rounded-xl bg-brand-deep p-3 text-white">
                <span className="font-display flex size-9 items-center justify-center rounded-lg bg-brand text-lg font-black text-brand-contrast">{c.short || "?"}</span>
                <span className="font-display text-xl font-extrabold">{c.name || "Tu liga"}</span>
              </div>
              <Button className="w-full">Botón principal</Button>
              <p className="text-xs text-muted-foreground">
                {c.city} · {c.contactPhone}
              </p>
            </div>
          </div>
        )}

        {tab === "paquete" && (
          <div className="space-y-6">
            <div className="grid gap-3 md:grid-cols-3">
              {packages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={c.package === p.id}
                  onClick={() => setC((prev) => ({ ...prev, package: p.id, modules: { envivo: p.modules.includes("envivo"), liguilla: p.modules.includes("liguilla"), estadisticas: p.modules.includes("estadisticas"), pagos: p.modules.includes("pagos") } }))}
                  className={cn("space-y-2 rounded-2xl bg-card p-5 text-left ring-1", c.package === p.id ? "ring-2 ring-brand" : "ring-foreground/10 hover:ring-foreground/25")}
                >
                  <span className="flex items-baseline justify-between">
                    <span className="font-display text-2xl font-extrabold">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{p.price}</span>
                  </span>
                  <span className="block text-sm text-muted-foreground">{p.text}</span>
                </button>
              ))}
            </div>
            <div className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
              {(Object.keys(moduleLabels) as ModuleId[]).map((m) => (
                <div key={m} className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <Label htmlFor={`mod-${m}`}>{moduleLabels[m].label}</Label>
                    <p className="text-sm text-muted-foreground">{moduleLabels[m].text}</p>
                  </div>
                  <Switch id={`mod-${m}`} checked={c.modules[m]} onCheckedChange={(v) => setC((p) => ({ ...p, modules: { ...p.modules, [m]: v } }))} />
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">El proveedor activa el paquete; en la demo puedes probar cómo se ve la app con cada módulo apagado.</p>
          </div>
        )}

        {tab === "cuotas" && (
          <div className="grid max-w-2xl gap-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:grid-cols-2">
            {(
              [
                ["inscripcion", "Inscripción por equipo y temporada"],
                ["arbitraje", "Arbitraje por partido (cada equipo)"],
                ["roja", "Multa por tarjeta roja"],
                ["amarilla", "Multa por amarilla (opcional)"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={`fee-${k}`}>{label}</Label>
                <div className="relative">
                  <span className="absolute top-2 left-3 text-sm text-muted-foreground">$</span>
                  <Input id={`fee-${k}`} type="number" min={0} className="pl-6" value={c.fees[k]} onChange={(e) => setC((p) => ({ ...p, fees: { ...p.fees, [k]: Number(e.target.value) || 0 } }))} />
                </div>
              </div>
            ))}
            <p className="text-sm text-muted-foreground sm:col-span-2">Los cargos de arbitraje y multas se generan solos al firmar cada cédula.</p>
          </div>
        )}
      </div>
    </RequireAuth>
  )
}
