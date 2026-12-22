"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { BanknoteIcon, ClipboardListIcon, GavelIcon, HistoryIcon, MapPinIcon, PaletteIcon, SearchIcon, ShieldCheckIcon, ShirtIcon, Trash2Icon, TrophyIcon, UserPlusIcon, UsersIcon, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { brands } from "@/components/sport/brand/brand-switcher"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { api, fileUrl } from "@/lib/api/client"
import { ROLE_LABELS, useAct, useApi, useInstance, useSession } from "@/lib/api/hooks"
import type { AuditRow, Instance, InviteRow, Page, PendingRoster, Role, UserRow } from "@/lib/api/types"
import { ACTION_LABELS, Chips, timeAgo, UrlTabs, useNow } from "./common"
import { Onboarding } from "./home"
import { Query, RequireAuth, ScreenHeader } from "./shell"

// ---------------------------------------------------------------- panel

export function AdminHubScreen() {
  const { data: inst } = useInstance()
  const items: { href: string; title: string; note: string; icon: LucideIcon; show?: boolean }[] = [
    { href: "/ligas", title: "Ligas y temporadas", note: "Reglas, inscripción, calendario, liguilla", icon: TrophyIcon },
    { href: "/sedes", title: "Sedes y canchas", note: "Fotos, ubicación y bloqueos", icon: MapPinIcon },
    { href: "/admin/equipos", title: "Equipos", note: "Datos, colores y DT", icon: ShirtIcon },
    { href: "/admin/usuarios", title: "Usuarios y roles", note: "Cuentas, invitaciones y validación", icon: UsersIcon },
    { href: "/admin/disciplina", title: "Disciplina", note: "Sanciones activas e historial", icon: GavelIcon },
    { href: "/admin/pagos", title: "Pagos", note: "Cargos, cobros y saldos", icon: BanknoteIcon, show: inst?.setupDone ? inst.modules.pagos : false },
    { href: "/admin/bitacora", title: "Bitácora", note: "Quién cambió qué", icon: HistoryIcon },
    { href: "/admin/configuracion", title: "Configuración", note: "Marca, paquete y cuotas", icon: PaletteIcon },
  ]
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Administrar" description={inst?.setupDone ? inst.name : ""} />
      <div className="space-y-6">
        <Onboarding />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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

function InviteSheet({ open, onOpenChange, initialRole }: { open: boolean; onOpenChange: (o: boolean) => void; initialRole: Role }) {
  const act = useAct()
  const teams = useApi<{ id: string; name: string }[]>(["teams"], open ? "/teams" : null)
  const [role, setRole] = useState<Role>(initialRole)
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [teamId, setTeamId] = useState("")
  const [sent, setSent] = useState<{ code: string; link: string } | null>(null)
  const needsTeam = role === "dt" || role === "delegado"
  const options = (teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))
  const close = () => {
    onOpenChange(false)
    setSent(null)
    setName("")
    setContact("")
    setTeamId("")
  }
  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Invitar usuario</SheetTitle>
          <SheetDescription>Le llega un código por WhatsApp o correo para crear su cuenta. A los jugadores los invita su DT desde el plantel.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          {sent ? (
            <div className="space-y-3 rounded-xl bg-brand-soft p-4 ring-1 ring-brand/30">
              <p className="font-semibold">Invitación enviada</p>
              <p className="font-display text-center text-4xl font-black tracking-widest">{sent.code}</p>
              <Button variant="outline" className="w-full" onClick={() => navigator.clipboard?.writeText(sent.link).then(() => toast.success("Enlace copiado"), () => {})}>
                Copiar enlace
              </Button>
              <Button className="w-full" onClick={close}>
                Listo
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1">
                {(["admin", "arbitro", "asistente", "dt"] as const).map((r) => (
                  <Button key={r} size="sm" variant={role === r ? "default" : "outline"} onClick={() => setRole(r)}>
                    {ROLE_LABELS[r]}
                  </Button>
                ))}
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
                  <Select items={options} value={teamId} onValueChange={(v) => v && setTeamId(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Elige un equipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((t) => (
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
              disabled={name.trim().length < 3 || contact.trim().length < 6 || (needsTeam && !teamId)}
              onClick={async () => {
                const r = await act(() => api<{ code: string; link: string }>("/invites", { body: { name: name.trim(), contact: contact.trim(), role, ...(needsTeam ? { teamId } : {}) } }), { invalidate: [["invites"]] })
                if (r) setSent(r)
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

const INSTANCE_ROLES = ["admin", "arbitro", "asistente"] as const

function Accounts() {
  const act = useAct()
  const { user: me } = useSession()
  const [q, setQ] = useState("")
  const [role, setRole] = useState<string>("todos")
  const users = useApi<Page<UserRow>>(["users", q, role], `/users?limit=100${q.trim().length >= 2 ? `&q=${encodeURIComponent(q.trim())}` : ""}${role !== "todos" ? `&role=${role}` : ""}`)
  const save = (u: UserRow, patch: { roles?: string[]; active?: boolean }) => act(() => api(`/users/${u.id}`, { method: "PATCH", body: patch }), { success: "Usuario actualizado", invalidate: [["users"]] })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input placeholder="Buscar por nombre, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" aria-label="Buscar usuarios" />
        </div>
        <Chips options={[{ id: "todos", label: "Todos" }, ...(["admin", "arbitro", "asistente", "dt", "jugador"] as const).map((r) => ({ id: r, label: ROLE_LABELS[r] }))]} value={role} onChange={setRole} label="Rol" />
      </div>
      <Query q={users}>
        {(page) => (
          <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-foreground/10">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead className="text-right">Activo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.items.map((u) => {
                  const own = u.roles.filter((r): r is (typeof INSTANCE_ROLES)[number] => (INSTANCE_ROLES as readonly string[]).includes(r))
                  return (
                    <TableRow key={u.id} className={cn(!u.active && "opacity-50")}>
                      <TableCell>
                        <p className="font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {u.email} · {u.phone}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {INSTANCE_ROLES.map((r) => {
                            const on = own.includes(r)
                            return (
                              <button key={r} type="button" aria-pressed={on} disabled={u.id === me?.id && r === "admin"} onClick={() => save(u, { roles: on ? own.filter((x) => x !== r) : [...own, r] })} className={cn("rounded-full px-2 py-0.5 text-xs font-medium", on ? "bg-foreground text-background" : "ring-1 ring-foreground/15")}>
                                {ROLE_LABELS[r]}
                              </button>
                            )
                          })}
                          {u.roles.filter((r) => !(INSTANCE_ROLES as readonly string[]).includes(r)).map((r) => (
                            <span key={r} className="rounded-full bg-muted px-2 py-0.5 text-xs" title="Por equipo o plantel">
                              {ROLE_LABELS[r]}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Switch checked={u.active} disabled={u.id === me?.id} aria-label={u.active ? "Desactivar cuenta" : "Activar cuenta"} onCheckedChange={(v) => save(u, { active: v })} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {page.items.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nadie coincide con la búsqueda.</p>}
            {page.nextCursor && (
              <p className="border-t px-4 py-3 text-sm text-muted-foreground">
                Se muestran los primeros {page.items.length}. Escribe el nombre completo, el correo o el teléfono, o filtra por rol, para encontrar a alguien más.
              </p>
            )}
          </div>
        )}
      </Query>
    </div>
  )
}

function Validate() {
  const act = useAct()
  const q = useApi<PendingRoster[]>(["pending"], "/rosters/pending")
  return (
    <Query q={q}>
      {(rows) =>
        rows.length === 0 ? (
          <EmptyState icon={ShieldCheckIcon} title="Nada por validar" description="Cuando un DT invite a un jugador nuevo, aparecerá aquí para revisar su foto, identificación y edad." />
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rows.map((p) => (
              <li key={p.rosterId} className="flex gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-xs text-muted-foreground">
                  {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
                  {p.photoFileId ? <img src={fileUrl(`/files/${p.photoFileId}`)} alt={`Foto de ${p.name}`} className="size-full object-cover" /> : "Sin foto"}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {p.team} · #{p.number} · {p.birthDate ? `Nac. ${p.birthDate}` : "Sin fecha de nacimiento"}
                  </p>
                  {p.idDocumentFileId && (
                    <a href={fileUrl(`/files/${p.idDocumentFileId}`)} target="_blank" rel="noreferrer" className="text-xs text-brand underline">
                      Ver identificación
                    </a>
                  )}
                  <p className="text-xs text-muted-foreground">{p.hasAccount ? "Ya creó su cuenta" : "Aún no acepta la invitación"}</p>
                  <Button size="sm" className="mt-1" disabled={!p.hasAccount} onClick={() => act(() => api(`/rosters/${p.rosterId}/validate`, { method: "POST" }), { success: `${p.name} ya puede jugar`, invalidate: [["pending"], ["team"]] })}>
                    <ShieldCheckIcon /> Validar registro
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )
      }
    </Query>
  )
}

function Invites() {
  const act = useAct()
  const now = useNow(60_000)
  const q = useApi<InviteRow[]>(["invites"], "/invites")
  return (
    <Query q={q}>
      {(rows) => (
        <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Invitado</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i) => {
                const expired = !i.usedAt && now && new Date(i.expiresAt).getTime() < now
                return (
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
                      {i.team && <span className="block text-xs text-muted-foreground">{i.team}</span>}
                    </TableCell>
                    <TableCell>{i.usedAt ? <span className="text-emerald-700 dark:text-emerald-400">Aceptada</span> : expired ? <span className="text-muted-foreground">Vencida</span> : <span className="text-amber-700 dark:text-amber-400">Pendiente</span>}</TableCell>
                    <TableCell className="text-right">
                      {!i.usedAt && (
                        <Button variant="ghost" size="icon-sm" aria-label={`Cancelar invitación ${i.code}`} onClick={() => act(() => api(`/invites/${i.code}`, { method: "DELETE" }), { success: "Invitación cancelada", invalidate: [["invites"], ["pending"]] })}>
                          <Trash2Icon />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Sin invitaciones.</p>}
        </div>
      )}
    </Query>
  )
}

export function UsersScreen() {
  const search = useSearchParams()
  const router = useRouter()
  const tab = search.get("tab") ?? "cuentas"
  const invitar = search.get("invitar")
  const [open, setOpen] = useState(!!invitar)
  const tabs = [
    { id: "cuentas", label: "Cuentas" },
    { id: "validar", label: "Por validar" },
    { id: "invitaciones", label: "Invitaciones" },
  ]
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader
        title="Usuarios"
        description="Cuentas, roles, invitaciones y registros por validar."
        back={{ href: "/admin", label: "Administrar" }}
        actions={
          <Button onClick={() => setOpen(true)}>
            <UserPlusIcon /> Invitar usuario
          </Button>
        }
      />
      <div className="space-y-4">
        <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/admin/usuarios?tab=${t}`, { scroll: false })} />
        {tab === "cuentas" && <Accounts />}
        {tab === "validar" && <Validate />}
        {tab === "invitaciones" && <Invites />}
      </div>
      <InviteSheet open={open} onOpenChange={setOpen} initialRole={invitar === "dt" ? "dt" : "arbitro"} />
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- bitácora


export function AuditScreen() {
  const now = useNow(60_000)
  const [q, setQ] = useState("")
  const [entity, setEntity] = useState("todas")
  const audit = useApi<{ items: AuditRow[]; nextCursor: string | null }>(["audit", q, entity], `/audit?limit=100${q.trim().length >= 2 ? `&q=${encodeURIComponent(q.trim())}` : ""}${entity !== "todas" ? `&entity=${entity}` : ""}`)
  const entities = [
    { id: "todas", label: "Todo" },
    { id: "match", label: "Partidos" },
    { id: "season", label: "Temporadas" },
    { id: "roster", label: "Planteles" },
    { id: "payment", label: "Pagos" },
    { id: "user", label: "Usuarios" },
    { id: "sanction", label: "Sanciones" },
  ]
  return (
    <RequireAuth roles={["admin"]}>
      <ScreenHeader title="Bitácora" description="Toda acción sensible queda registrada: quién, cuándo, qué cambió y por qué." back={{ href: "/admin", label: "Administrar" }} />
      <div className="space-y-4">
        <div className="relative max-w-md">
          <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input placeholder="Buscar por persona o motivo" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" aria-label="Buscar en la bitácora" />
        </div>
        <Chips options={entities} value={entity} onChange={setEntity} label="Tipo" />
        <Query q={audit}>
          {(d) =>
            d.items.length === 0 ? (
              <EmptyState icon={ClipboardListIcon} title="Sin registros" description="Aquí aparecen los cambios de resultados, sanciones, pagos y usuarios." />
            ) : (
              <ol className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
                {d.items.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 text-sm">
                    <span className="w-36 shrink-0 text-xs text-muted-foreground tabular-nums">
                      {new Date(a.at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      {now ? <span className="block">{timeAgo(a.at, now)}</span> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong>{a.who ?? "Sistema"}</strong> {ACTION_LABELS[a.action] ?? a.action.replaceAll("_", " ")}
                      {a.reason && <span className="block text-muted-foreground">Motivo: {a.reason}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )
          }
        </Query>
      </div>
    </RequireAuth>
  )
}

// ---------------------------------------------------------------- configuración

type Config = Extract<Instance, { setupDone: true }>
const modulesInfo = {
  envivo: ["Partido en vivo", "Cronómetro, eventos minuto a minuto y página En vivo."],
  liguilla: ["Liguilla", "Cuadro de eliminación, campeón y salón de la fama."],
  estadisticas: ["Estadísticas", "Goleo, tarjetas y fair play."],
  pagos: ["Pagos", "Inscripciones, arbitrajes, multas y estado de cuenta."],
} as const

function SettingsForm({ initial }: { initial: Config }) {
  const act = useAct()
  const search = useSearchParams()
  const router = useRouter()
  const tab = search.get("tab") ?? "marca"
  const [c, setC] = useState(initial)
  const [fields, setFields] = useState<Record<string, string>>({})
  const set = <K extends keyof Config>(k: K, v: Config[K]) => setC((p) => ({ ...p, [k]: v }))
  const fees = c.fees ?? { inscripcion: 0, arbitraje: 0, roja: 0, amarilla: 0 }
  const save = () =>
    act(() => api("/instance", { method: "PATCH", body: { name: c.name, short: c.short, color: c.color, city: c.city, contactEmail: c.contactEmail || undefined, contactPhone: c.contactPhone || undefined, timezone: c.timezone, currency: c.currency, package: c.package, modules: c.modules, fees } }), { success: "Configuración guardada", invalidate: [["instance"]], onFields: setFields })
  return (
    <>
      <ScreenHeader title="Configuración" description="Lo que cambia entre dueños sin tocar el código." back={{ href: "/admin", label: "Administrar" }} actions={<Button onClick={save}>Guardar cambios</Button>} />
      <div className="space-y-6">
        <UrlTabs
          tabs={[
            { id: "marca", label: "Marca y contacto" },
            { id: "modulos", label: "Paquete y módulos" },
            { id: "cuotas", label: "Cuotas" },
          ]}
          active={tab}
          onChange={(t) => router.replace(`/admin/configuracion?tab=${t}`, { scroll: false })}
        />
        {tab === "marca" && (
          <div className="grid grid-cols-1 gap-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:grid-cols-2">
            {(
              [
                ["name", "Nombre comercial"],
                ["short", "Siglas"],
                ["city", "Ciudad"],
                ["contactEmail", "Correo de contacto"],
                ["contactPhone", "Teléfono / WhatsApp"],
                ["timezone", "Zona horaria"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={`cf-${k}`}>{label}</Label>
                <Input id={`cf-${k}`} value={(c[k] as string | null) ?? ""} onChange={(e) => set(k, e.target.value as never)} aria-invalid={!!fields[k]} />
                {fields[k] && <p className="text-xs text-destructive">{fields[k]}</p>}
              </div>
            ))}
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Color</Label>
              <div className="flex flex-wrap items-center gap-2">
                {brands.map((b) => (
                  <button key={b.id} type="button" aria-pressed={c.color === b.swatch} onClick={() => set("color", b.swatch)} className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", c.color === b.swatch ? "ring-2 ring-foreground" : "ring-foreground/15")}>
                    <span className="size-5 rounded-full" style={{ backgroundColor: b.swatch }} /> {b.label}
                  </button>
                ))}
                <label className="flex items-center gap-2 text-sm">
                  Otro <Input type="color" value={c.color} onChange={(e) => set("color", e.target.value)} className="h-9 w-14 p-1" />
                </label>
              </div>
            </div>
          </div>
        )}
        {tab === "modulos" && (
          <div className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
            {(Object.keys(modulesInfo) as (keyof typeof modulesInfo)[]).map((m) => (
              <div key={m} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <Label htmlFor={`mod-${m}`}>{modulesInfo[m][0]}</Label>
                  <p className="text-sm text-muted-foreground">{modulesInfo[m][1]}</p>
                </div>
                <Switch id={`mod-${m}`} checked={c.modules[m]} onCheckedChange={(v) => set("modules", { ...c.modules, [m]: v })} />
              </div>
            ))}
          </div>
        )}
        {tab === "cuotas" && (
          <div className="grid max-w-2xl gap-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 sm:grid-cols-2">
            {(
              [
                ["inscripcion", "Inscripción por equipo y temporada"],
                ["arbitraje", "Arbitraje por partido (cada equipo)"],
                ["roja", "Multa por tarjeta roja"],
                ["amarilla", "Multa por amarilla (0 = no se cobra)"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="space-y-1.5">
                <Label htmlFor={`fee-${k}`}>{label}</Label>
                <div className="relative">
                  <span className="absolute top-2 left-3 text-sm text-muted-foreground">$</span>
                  <Input id={`fee-${k}`} type="number" min={0} className="pl-6" value={fees[k] / 100} onChange={(e) => set("fees", { ...fees, [k]: Math.round((Number(e.target.value) || 0) * 100) })} />
                </div>
              </div>
            ))}
            <p className="text-sm text-muted-foreground sm:col-span-2">Los cargos de arbitraje y multas se generan solos al firmar cada cédula.</p>
          </div>
        )}
      </div>
    </>
  )
}

export function SettingsScreen() {
  const q = useInstance()
  return (
    <RequireAuth roles={["admin"]}>
      <Query q={q}>{(i) => (i.setupDone ? <SettingsForm initial={i} /> : null)}</Query>
    </RequireAuth>
  )
}
