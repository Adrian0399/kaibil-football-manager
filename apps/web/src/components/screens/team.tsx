"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { CheckIcon, CrownIcon, HeartPulseIcon, ShieldCheckIcon, Trash2Icon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { PlayerRow } from "@/components/sport/players/player-row"
import { TeamHeader } from "@/components/sport/teams/team-header"
import { formations, LineupPitch } from "@/components/sport/teams/lineup-pitch"
import { api } from "@/lib/api/client"
import { money, useAct, useApi, useInstance, useSession } from "@/lib/api/hooks"
import type { Account, MatchDetail, MatchListItem, RosterRow, Standings, TeamDetail } from "@/lib/api/types"
import { Empty, formatDate, MatchList, Section, UrlTabs } from "./common"
import { NotFound, Query } from "./shell"

const positions = [
  { value: "POR", label: "Portero" },
  { value: "DEF", label: "Defensa" },
  { value: "MED", label: "Medio" },
  { value: "DEL", label: "Delantero" },
]
const posName = Object.fromEntries(positions.map((p) => [p.value, p.label])) as Record<string, string>

// ---------------------------------------------------------------- alta de jugadores

function AddPlayerSheet({ team, seasonTeamId, open, onOpenChange }: { team: TeamDetail; seasonTeamId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const act = useAct()
  const [mode, setMode] = useState<"nuevo" | "existente">("nuevo")
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [number, setNumber] = useState("")
  const [position, setPosition] = useState("MED")
  const [q, setQ] = useState("")
  const [sent, setSent] = useState<{ code: string; link: string } | null>(null)
  const search = useApi<{ id: string; name: string; position: string | null; teams: string[] }[]>(["players", q], mode === "existente" && q.trim().length >= 2 ? `/players?q=${encodeURIComponent(q.trim())}` : null)
  const used = new Set(team.roster.map((r) => r.number))
  const n = Number(number)
  const taken = number !== "" && used.has(n)
  const inv = [["team", team.id], ["roster"]]
  const close = () => {
    onOpenChange(false)
    setSent(null)
    setName("")
    setContact("")
    setNumber("")
    setQ("")
  }

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Agregar jugador</SheetTitle>
          <SheetDescription>Un jugador puede estar en equipos de ligas distintas, pero solo en uno por liga.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          {sent ? (
            <div className="space-y-3 rounded-xl bg-brand-soft p-4 ring-1 ring-brand/30">
              <p className="font-semibold">Invitación enviada</p>
              <p className="text-sm text-muted-foreground">Le llegó el enlace para crear su cuenta y subir su foto. Aparece como “por validar” hasta que el administrador revise su registro.</p>
              <p className="font-display text-center text-4xl font-black tracking-widest">{sent.code}</p>
              <Button variant="outline" className="w-full" onClick={() => navigator.clipboard?.writeText(sent.link).then(() => toast.success("Enlace copiado"), () => {})}>
                Copiar enlace de registro
              </Button>
              <Button className="w-full" onClick={close}>
                Listo
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(["nuevo", "existente"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn("rounded-md py-1.5 text-sm font-medium", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}>
                    {m === "nuevo" ? "Jugador nuevo" : "Ya tiene cuenta"}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ap-num">Dorsal</Label>
                  <Input id="ap-num" type="number" min={0} max={99} value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={taken} />
                </div>
                <div className="space-y-1.5">
                  <Label>Posición</Label>
                  <Select items={positions} value={position} onValueChange={(v) => v && setPosition(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {positions.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {taken && <p className="text-xs text-destructive">El {n} ya lo usa otro jugador.</p>}
              {mode === "nuevo" ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="ap-name">Nombre completo</Label>
                    <Input id="ap-name" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ap-contact">WhatsApp o correo</Label>
                    <Input id="ap-contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="81 1234 5678" />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="ap-q">Buscar por nombre</Label>
                  <Input id="ap-q" value={q} onChange={(e) => setQ(e.target.value)} />
                  <ul className="space-y-2">
                    {(search.data ?? []).map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border p-3">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.teams.length ? `Juega en ${p.teams.join(", ")}` : "Sin equipo"}</span>
                        </span>
                        <Button
                          size="sm"
                          disabled={!number || taken}
                          onClick={async () => (await act(() => api(`/season-teams/${seasonTeamId}/roster`, { body: { playerId: p.id, number: n, position } }), { success: `${p.name} se unió a ${team.name}`, invalidate: inv })) && close()}
                        >
                          Agregar
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {q.trim().length >= 2 && search.data?.length === 0 && <p className="text-sm text-muted-foreground">Nadie con cuenta con ese nombre. Invítalo como jugador nuevo.</p>}
                </div>
              )}
            </>
          )}
        </div>
        {!sent && mode === "nuevo" && (
          <SheetFooter>
            <Button
              disabled={name.trim().length < 3 || !number || taken || contact.trim().length < 6}
              onClick={async () => {
                const r = await act(() => api<{ code: string; link: string }>("/invites", { body: { name: name.trim(), contact: contact.trim(), role: "jugador", teamId: team.id, number: n, position } }), { invalidate: inv })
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

// ---------------------------------------------------------------- alineación del próximo partido

function LineupTab({ team, seasonTeamId, modality }: { team: TeamDetail; seasonTeamId: string; modality: string }) {
  const act = useAct()
  const upcoming = useApi<MatchListItem[]>(["matches", "team-next", seasonTeamId], `/matches?seasonTeamId=${seasonTeamId}&status=programado,reprogramado`)
  const next = upcoming.data?.find((m) => m.date)
  const detail = useApi<MatchDetail>(["match", next?.id], next ? `/matches/${next.id}` : null)
  const options = Object.keys(formations)
    .filter((f) => f.startsWith(`${modality} `))
    .map((f) => ({ value: f, label: f.split(" ")[1]! }))
  const current = detail.data?.lineups.filter((l) => l.seasonTeamId === seasonTeamId && l.starter)
  const [formation, setFormation] = useState(options[0]?.value ?? "")
  const [picked, setPicked] = useState<string[] | null>(null)
  const chosen = picked ?? current?.map((l) => l.playerId) ?? []
  const size = (formations[formation] ?? []).reduce((a, b) => a + b, 0)
  const ok = (r: RosterRow) => r.status === "activo"
  const ordered = chosen.map((id) => team.roster.find((r) => r.playerId === id)!).filter(Boolean)

  if (!next) return <Empty>No hay partidos próximos para armar la alineación.</Empty>
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(0,24rem)]">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Próximo partido: <strong>{next.home.name} vs {next.away.name}</strong>, {formatDate(next.date)} {next.time}.
        </p>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label>Formación</Label>
            <Select items={options} value={formation} onValueChange={(v) => v && (setFormation(v), setPicked(chosen.slice(0, (formations[v] ?? []).reduce((a, b) => a + b, 0))))}>
              <SelectTrigger className="w-40">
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
          <p className="pb-2 text-sm text-muted-foreground">
            <span className="font-display text-2xl font-black text-foreground tabular-nums">{chosen.length}</span>/{size} titulares
          </p>
        </div>
        <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {team.roster.map((p) => {
            const on = chosen.includes(p.playerId)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={!ok(p) || (!on && chosen.length >= size)}
                  aria-pressed={on}
                  onClick={() => setPicked(on ? chosen.filter((x) => x !== p.playerId) : [...chosen, p.playerId])}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50 disabled:opacity-50"
                >
                  <span className={cn("flex size-6 items-center justify-center rounded-md border", on && "border-brand bg-brand text-brand-contrast")}>{on && <CheckIcon className="size-4" />}</span>
                  <span className="font-display w-8 text-xl font-black tabular-nums">{p.number}</span>
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{ok(p) ? posName[p.position ?? "MED"] : { suspendido: "Suspendido", lesionado: "Lesionado", pendiente: "Por validar", baja: "Baja", activo: "" }[p.status]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="space-y-3">
        <LineupPitch formation={formation} players={ordered.map((p) => ({ number: p.number, name: p.name.split(" ").slice(-1)[0] ?? p.name }))} />
        <Button className="w-full" size="lg" disabled={chosen.length !== size} onClick={() => act(() => api(`/matches/${next.id}/lineup`, { method: "PUT", body: { seasonTeamId, formation, starters: chosen } }), { success: "Alineación guardada. El árbitro la verá en el pase de lista.", invalidate: [["match", next.id]] })}>
          Guardar alineación
        </Button>
      </div>
    </div>
  )
}

function AccountTab({ seasonTeamId }: { seasonTeamId: string }) {
  const q = useApi<Account>(["account", seasonTeamId], `/season-teams/${seasonTeamId}/account`)
  const { data: inst } = useInstance()
  return (
    <Query q={q}>
      {(a) => (
        <section className="max-w-2xl overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          <header className="flex items-end justify-between gap-3 border-b p-4">
            <p className="text-sm text-muted-foreground">Estado de cuenta</p>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Saldo pendiente</p>
              <p className={cn("font-display text-3xl leading-none font-black tabular-nums", a.owed > 0 && "text-red-700 dark:text-red-400")}>{money(a.owed)}</p>
            </div>
          </header>
          <ul className="divide-y">
            {a.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span>
                  {i.description}
                  <span className="block text-xs text-muted-foreground">{i.dueDate ? `Vence ${formatDate(i.dueDate, { day: "numeric", month: "short" })}` : ""}</span>
                </span>
                <span className="text-right">
                  <span className="block font-medium tabular-nums">{money(i.amount)}</span>
                  <span className={cn("text-xs font-medium", { pagado: "text-emerald-700 dark:text-emerald-400", pendiente: "text-amber-700 dark:text-amber-400", vencido: "text-red-700 dark:text-red-400", cancelado: "text-muted-foreground" }[i.status])}>{{ pagado: "Pagado", pendiente: "Pendiente", vencido: "Vencido", cancelado: "Cancelado" }[i.status]}</span>
                </span>
              </li>
            ))}
          </ul>
          {a.owed > 0 && inst?.setupDone && <footer className="border-t p-4 text-sm text-muted-foreground">Paga en la sede o por transferencia y envía el comprobante al {inst.contactPhone}.</footer>}
        </section>
      )}
    </Query>
  )
}

// ---------------------------------------------------------------- pantalla

export function TeamScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const act = useAct()
  const { role } = useSession()
  const { data: inst } = useInstance()
  const [adding, setAdding] = useState(search.get("invitar") === "1")
  const q = useApi<TeamDetail>(["team", id], `/teams/${id}`)

  return (
    <Query q={q} notFound={<NotFound what="este equipo" href="/ligas" label="Ver ligas" />}>
      {(team) => {
        const current = team.seasons.find((s) => s.seasonStatus !== "cerrada" && s.status === "inscrito") ?? team.seasons.at(-1)
        const manage = team.canManage
        const tabs = [
          { id: "plantel", label: "Plantel" },
          { id: "partidos", label: "Partidos" },
          ...(manage ? [{ id: "alineacion", label: "Alineación" }] : []),
          ...(manage && inst?.setupDone && inst.modules.pagos ? [{ id: "pagos", label: "Pagos" }] : []),
        ]
        const requested = search.get("tab") ?? "plantel"
        const tab = tabs.some((t) => t.id === requested) ? requested : "plantel"
        const inv = [["team", team.id], ["roster"]]
        return (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {current ? (
                <Link href={`/ligas/${current.leagueId}?tab=equipos`} className="text-sm text-muted-foreground hover:text-foreground">
                  ← {current.league}
                </Link>
              ) : (
                <span />
              )}
              {manage && current && (
                <Button onClick={() => setAdding(true)}>
                  <UserPlusIcon /> Agregar jugador
                </Button>
              )}
            </div>
            <TeamPageHeader team={team} seasonTeamId={current?.id} seasonId={current?.seasonId} league={current?.league ?? ""} />
            <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/equipos/${team.id}?tab=${t}`, { scroll: false })} />

            {tab === "plantel" &&
              (team.roster.length === 0 ? (
                <Empty>El plantel está vacío.</Empty>
              ) : (
                <div className="space-y-6">
                  {["POR", "DEF", "MED", "DEL", null].map((pos) => {
                    const group = team.roster.filter((p) => (p.position ?? null) === pos)
                    if (!group.length) return null
                    return (
                      <Section key={pos ?? "sin"} title={pos ? `${posName[pos]}s` : "Sin posición"}>
                        <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
                          {group.map((p) => (
                            <li key={p.id} className="flex items-center">
                              <Link href={`/jugadores/${p.playerId}`} className="min-w-0 flex-1 px-3 hover:bg-muted/50">
                                <PlayerRow player={{ id: p.playerId, name: p.name, number: p.number, position: (p.position ?? "MED") as "MED", status: p.status === "baja" ? "activo" : p.status, goals: 0, yellow: 0, red: 0, captain: p.captain }} />
                              </Link>
                              {manage && (
                                <div className="mr-1 flex shrink-0 gap-0.5 sm:mr-2 sm:gap-1">
                                  {role === "admin" && p.status === "pendiente" && (
                                    <Button variant="ghost" size="icon-sm" aria-label={`Validar a ${p.name}`} title="Validar registro" onClick={() => act(() => api(`/rosters/${p.id}/validate`, { method: "POST" }), { success: `${p.name} ya puede jugar`, invalidate: inv })}>
                                      <ShieldCheckIcon />
                                    </Button>
                                  )}
                                  {!p.captain && p.status !== "pendiente" && (
                                    <Button variant="ghost" size="icon-sm" aria-label={`Hacer capitán a ${p.name}`} title="Capitán" onClick={() => act(() => api(`/rosters/${p.id}`, { method: "PATCH", body: { captain: true } }), { invalidate: inv })}>
                                      <CrownIcon />
                                    </Button>
                                  )}
                                  {(p.status === "activo" || p.status === "lesionado") && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      aria-label={p.status === "activo" ? `Marcar lesionado a ${p.name}` : `Dar de alta a ${p.name}`}
                                      title={p.status === "activo" ? "Lesionado" : "Recuperado"}
                                      onClick={() => act(() => api(`/rosters/${p.id}`, { method: "PATCH", body: { status: p.status === "activo" ? "lesionado" : "activo" } }), { invalidate: inv })}
                                    >
                                      {/* En celular solo el ícono: así el nombre del jugador cabe completo */}
                                      <HeartPulseIcon />
                                      <span className="hidden sm:inline">{p.status === "activo" ? "Lesionado" : "Recuperado"}</span>
                                    </Button>
                                  )}
                                  <Button variant="ghost" size="icon-sm" aria-label={`Dar de baja a ${p.name}`} onClick={() => confirm(`¿Dar de baja a ${p.name}?`) && act(() => api(`/rosters/${p.id}`, { method: "DELETE" }), { success: `${p.name} dado de baja`, invalidate: inv })}>
                                    <Trash2Icon />
                                  </Button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </Section>
                    )
                  })}
                </div>
              ))}

            {tab === "partidos" && current && <TeamMatches seasonTeamId={current.id} />}
            {tab === "alineacion" && current && <LineupTab team={team} seasonTeamId={current.id} modality={current.modality} />}
            {tab === "pagos" && current && <AccountTab seasonTeamId={current.id} />}
            {manage && current && <AddPlayerSheet team={team} seasonTeamId={current.id} open={adding} onOpenChange={setAdding} />}
          </div>
        )
      }}
    </Query>
  )
}

function TeamPageHeader({ team, seasonTeamId, seasonId, league }: { team: TeamDetail; seasonTeamId?: string; seasonId?: string; league: string }) {
  const t = useApi<Standings>(["standings", seasonId], seasonId ? `/seasons/${seasonId}/standings` : null)
  const row = t.data?.rows.find((r) => r.teamId === seasonTeamId)
  return <TeamHeader team={{ id: team.id, name: team.name, short: team.short, primary: team.primaryColor, secondary: team.secondaryColor }} league={league} modality={team.seasons.find((x) => x.id === seasonTeamId)?.modality ?? ""} coach={team.staff.find((x) => x.role === "dt")?.name ?? "Por asignar"} position={row?.position ?? 0} points={row?.pts ?? 0} form={row?.form ?? []} />
}

function TeamMatches({ seasonTeamId }: { seasonTeamId: string }) {
  const q = useApi<MatchListItem[]>(["matches", "team", seasonTeamId], `/matches?seasonTeamId=${seasonTeamId}`)
  const mine = (q.data ?? []).filter((m) => m.status !== "cancelado")
  const done = mine.filter((m) => ["validado", "forfeit"].includes(m.status)).reverse()
  const next = mine.filter((m) => !["validado", "forfeit"].includes(m.status))
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <Section title="Próximos">
        <MatchList matches={next} empty={<Empty>No quedan partidos.</Empty>} />
      </Section>
      <Section title="Jugados">
        <MatchList matches={done} empty={<Empty>Aún no juega ningún partido.</Empty>} />
      </Section>
    </div>
  )
}
