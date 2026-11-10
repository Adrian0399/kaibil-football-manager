"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { AlertTriangleIcon, CheckIcon, Trash2Icon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { positionNames, type PositionCode } from "@/components/demo/data"
import { PlayerRow } from "@/components/sport/players/player-row"
import { TeamHeader } from "@/components/sport/teams/team-header"
import { formations, LineupPitch } from "@/components/sport/teams/lineup-pitch"
import { inviteCode, uid } from "@/lib/proto/seed"
import { FINISHED, leagueMatches, leagueOf, me, rosterOf, standings, whoName } from "@/lib/proto/selectors"
import { stamp, useProto } from "@/lib/proto/store"
import type { InviteRec, PlayerRec, ProtoView, TeamRec } from "@/lib/proto/types"
import { MatchList, Section, UrlTabs } from "./common"
import { NotFound } from "./shell"
import { TeamAccount } from "./admin-ops"

const positionOrder: PositionCode[] = ["POR", "DEF", "MED", "DEL"]

export function canManageTeam(state: ProtoView, teamId: string) {
  return state.role === "admin" || (state.role === "dt" && !!me(state)?.teamIds.includes(teamId))
}

/**
 * Regla: un jugador solo puede estar en un equipo por liga.
 * Devuelve el equipo que ya lo tiene en esta liga, si existe.
 */
function teamInSameLeague(state: ProtoView, playerId: string, team: TeamRec) {
  return Object.values(state.teams).find((t) => t.id !== team.id && t.leagueId === team.leagueId && t.playerIds.includes(playerId))
}

// ---------------------------------------------------------------- Invitar jugador

function InviteSheet({ team, open, onOpenChange }: { team: TeamRec; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { state, dispatch } = useProto()
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState<"buscar" | "nuevo">("buscar")
  const [name, setName] = useState("")
  const [number, setNumber] = useState("")
  const [position, setPosition] = useState<PositionCode>("MED")
  const [contact, setContact] = useState("")
  const [sent, setSent] = useState<InviteRec | null>(null)

  const q = query.trim().toLowerCase()
  const results = q.length < 2 ? [] : Object.values(state.players).filter((p) => p.name.toLowerCase().includes(q) && !team.playerIds.includes(p.id)).slice(0, 6)
  const usedNumbers = new Set(team.playerIds.map((pid) => state.players[pid]?.number))
  const num = Number(number)
  const numberTaken = number !== "" && usedNumbers.has(num)
  const who = whoName(state)

  const close = () => {
    onOpenChange(false)
    setQuery("")
    setName("")
    setNumber("")
    setContact("")
    setSent(null)
    setMode("buscar")
  }

  const addExisting = (p: PlayerRec) => {
    dispatch({ type: "invite", teamId: team.id, player: p, isNew: false, at: stamp(), who })
    toast.success(`${p.name} se unió a ${team.name}`)
    close()
  }

  const addNew = () => {
    const player: PlayerRec = { id: uid("p"), name: name.trim(), number: num, position, status: "pendiente", birthDate: "Por capturar" }
    const invite: InviteRec = {
      code: inviteCode(team.short),
      name: player.name,
      contact: contact.trim(),
      role: "jugador",
      teamId: team.id,
      playerId: player.id,
      createdAt: stamp(),
      createdBy: who,
    }
    dispatch({ type: "createInvite", invite, player, at: stamp() })
    setSent(invite)
  }

  const positions = positionOrder.map((p) => ({ value: p, label: positionNames[p] }))

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Invitar jugador</SheetTitle>
          <SheetDescription>Un jugador puede estar en equipos de ligas distintas, pero solo en uno por liga.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            {(["buscar", "nuevo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn("rounded-md py-1.5 text-sm font-medium", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
              >
                {m === "buscar" ? "Ya tiene cuenta" : "Jugador nuevo"}
              </button>
            ))}
          </div>

          {sent ? (
            <div className="space-y-3 rounded-xl bg-brand-soft p-4 ring-1 ring-brand/30">
              <p className="font-semibold">Invitación enviada a {sent.name}</p>
              <p className="text-sm text-muted-foreground">Le llegó por WhatsApp a {sent.contact}. Aparece en el plantel como “por validar” hasta que cree su cuenta y el administrador revise su identificación.</p>
              <p className="font-display text-center text-4xl font-black tracking-widest">{sent.code}</p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  const url = `${window.location.origin}/registro?codigo=${sent.code}`
                  navigator.clipboard?.writeText(url).catch(() => {})
                  toast.success("Enlace copiado")
                }}
              >
                Copiar enlace de registro
              </Button>
              <Button className="w-full" onClick={close}>
                Listo
              </Button>
            </div>
          ) : mode === "buscar" ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-q">Nombre</Label>
                <Input id="inv-q" autoFocus placeholder="Ej. Ramírez" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              {q.length >= 2 && results.length === 0 && <p className="text-sm text-muted-foreground">Nadie con ese nombre. Invítalo como jugador nuevo.</p>}
              <ul className="space-y-2">
                {results.map((p) => {
                  const conflict = teamInSameLeague(state, p.id, team)
                  const other = Object.values(state.teams).filter((t) => t.playerIds.includes(p.id))
                  return (
                    <li key={p.id} className="rounded-xl border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{p.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {positionNames[p.position]}
                            {other.length ? `. Juega en ${other.map((t) => t.name).join(", ")}` : ""}
                          </p>
                        </div>
                        <Button size="sm" disabled={!!conflict} onClick={() => addExisting(p)}>
                          Agregar
                        </Button>
                      </div>
                      {conflict && (
                        <p className="mt-2 flex items-start gap-1.5 text-xs text-destructive">
                          <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                          Ya está inscrito en {conflict.name}, de esta misma liga. Primero debe darse de baja de ese equipo.
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-name">Nombre completo</Label>
                <Input id="inv-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-num">Dorsal</Label>
                  <Input id="inv-num" type="number" min={1} max={99} value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={numberTaken} />
                </div>
                <div className="space-y-1.5">
                  <Label>Posición</Label>
                  <Select items={positions} value={position} onValueChange={(v) => v && setPosition(v as PositionCode)}>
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
              {numberTaken && <p className="text-xs text-destructive">El {num} ya lo usa otro jugador del equipo.</p>}
              <div className="space-y-1.5">
                <Label htmlFor="inv-contact">WhatsApp o correo</Label>
                <Input id="inv-contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="81 1234 5678" />
              </div>
              <p className="text-xs text-muted-foreground">Le llega un enlace por WhatsApp para crear su cuenta y subir foto e identificación.</p>
            </div>
          )}
        </div>
        {mode === "nuevo" && !sent && (
          <SheetFooter>
            <Button disabled={name.trim().length < 3 || !number || numberTaken || contact.trim().length < 6} onClick={addNew}>
              <UserPlusIcon /> Enviar invitación
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}

// ---------------------------------------------------------------- Alineación

function LineupEditor({ team, modality }: { team: TeamRec; modality: string }) {
  const { state, dispatch } = useProto()
  const options = Object.keys(formations)
    .filter((f) => f.startsWith(`${modality} `))
    .map((f) => ({ value: f, label: f.split(" ")[1]! }))
  const [formation, setFormation] = useState(options.some((o) => o.value === team.formation) ? team.formation : (options[0]?.value ?? team.formation))
  const [picked, setPicked] = useState<string[]>(team.lineup)
  const size = (formations[formation] ?? []).reduce((a, b) => a + b, 0)
  const players = team.playerIds.map((pid) => state.players[pid]!).sort((a, b) => positionOrder.indexOf(a.position) - positionOrder.indexOf(b.position))
  const available = (p: PlayerRec) => p.status === "activo"
  const ordered = picked.map((id) => state.players[id]!).sort((a, b) => positionOrder.indexOf(a.position) - positionOrder.indexOf(b.position))
  const hasKeeper = ordered.some((p) => p.position === "POR")

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= size ? prev : [...prev, id]))

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,24rem)]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label>Formación</Label>
            <Select items={options} value={formation} onValueChange={(v) => v && (setFormation(v), setPicked((p) => p.slice(0, (formations[v] ?? []).reduce((a, b) => a + b, 0))))}>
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
            <span className="font-display text-2xl font-black text-foreground tabular-nums">{picked.length}</span>/{size} titulares
          </p>
        </div>
        <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {players.map((p) => {
            const on = picked.includes(p.id)
            const ok = available(p)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={!ok || (!on && picked.length >= size)}
                  aria-pressed={on}
                  onClick={() => toggle(p.id)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50 disabled:opacity-50 disabled:hover:bg-transparent"
                >
                  <span className={cn("flex size-6 items-center justify-center rounded-md border", on && "border-brand bg-brand text-brand-contrast")}>{on && <CheckIcon className="size-4" />}</span>
                  <span className="font-display w-8 text-xl font-black tabular-nums">{p.number}</span>
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{ok ? positionNames[p.position] : p.status === "suspendido" ? "Suspendido" : p.status === "lesionado" ? "Lesionado" : "Por validar"}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="space-y-3">
        <LineupPitch formation={formation} players={ordered.map((p) => ({ number: p.number, name: p.name.split(" ").slice(-1)[0] ?? p.name }))} />
        {picked.length === size && !hasKeeper && <p className="text-sm text-destructive">Falta un portero entre los titulares.</p>}
        <Button
          className="w-full"
          size="lg"
          disabled={picked.length !== size || !hasKeeper}
          onClick={() => {
            dispatch({ type: "setLineup", teamId: team.id, formation, lineup: picked })
            toast.success("Alineación guardada. El árbitro la verá en el pase de lista.")
          }}
        >
          Guardar alineación
        </Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Pantalla

const tabs = [
  { id: "plantel", label: "Plantel" },
  { id: "partidos", label: "Partidos" },
  { id: "alineacion", label: "Alineación" },
]

export function TeamScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { state, dispatch } = useProto()
  const [inviteOpen, setInviteOpen] = useState(search.get("invitar") === "1")
  const team = state.teams[id]
  if (!team) return <NotFound what="este equipo" href="/ligas" label="Ver ligas" />

  const league = leagueOf(state, team.leagueId)!
  const manage = canManageTeam(state, team.id)
  const visibleTabs = [...(manage ? tabs : tabs.filter((t) => t.id !== "alineacion")), ...(manage && state.config.modules.pagos ? [{ id: "pagos", label: "Pagos" }] : [])]
  const requested = search.get("tab") ?? "plantel"
  const tab = visibleTabs.some((t) => t.id === requested) ? requested : "plantel"
  const rows = standings(state, league.id)
  const idx = rows.findIndex((r) => r.teamId === team.id)
  const row = rows[idx]!
  const roster = rosterOf(state, team.id)
  const matches = leagueMatches(state, league.id)
    .filter((m) => m.homeId === team.id || m.awayId === team.id)
    .sort((a, b) => a.round - b.round)
  const played = matches.filter((m) => FINISHED.has(m.status)).reverse()
  const upcoming = matches.filter((m) => !FINISHED.has(m.status))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/ligas/${league.id}?tab=equipos`} className="text-sm text-muted-foreground hover:text-foreground">
          ← {league.name}
        </Link>
        {manage && (
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlusIcon /> Invitar jugador
          </Button>
        )}
      </div>

      <TeamHeader team={team} league={league.name} modality={league.modality} coach={team.coach} position={idx + 1} points={row.pts} form={row.form} />

      <UrlTabs tabs={visibleTabs} active={tab} onChange={(t) => router.replace(`/equipos/${team.id}?tab=${t}`, { scroll: false })} />

      {tab === "plantel" && (
        <div className="space-y-6">
          {positionOrder.map((pos) => {
            const group = roster.filter((p) => p.position === pos)
            if (!group.length) return null
            return (
              <Section key={pos} title={`${positionNames[pos]}s`}>
                <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
                  {group.map((p) => (
                    <li key={p.id} className="flex items-center">
                      <Link href={`/jugadores/${p.id}`} className="min-w-0 flex-1 px-3 hover:bg-muted/50">
                        <PlayerRow player={p} />
                      </Link>
                      {manage && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="mr-2"
                          aria-label={`Dar de baja a ${p.name}`}
                          onClick={() => {
                            dispatch({ type: "removePlayer", teamId: team.id, playerId: p.id, at: stamp(), who: whoName(state) })
                            toast(`${p.name} ya no está en ${team.name}`)
                          }}
                        >
                          <Trash2Icon />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Section>
            )
          })}
        </div>
      )}

      {tab === "partidos" && (
        <div className="grid gap-8 lg:grid-cols-2">
          <Section title="Próximos">
            <MatchList matches={upcoming} empty={<p className="text-sm text-muted-foreground">No quedan partidos de temporada regular.</p>} />
          </Section>
          <Section title="Jugados">
            <MatchList matches={played} empty={<p className="text-sm text-muted-foreground">Aún no juega ningún partido.</p>} />
          </Section>
        </div>
      )}

      {tab === "alineacion" && manage && <LineupEditor key={team.id} team={team} modality={league.modality} />}

      {tab === "pagos" && manage && (
        <div className="max-w-2xl">
          <TeamAccount teamId={team.id} manage={state.role === "admin"} />
        </div>
      )}

      {manage && <InviteSheet team={team} open={inviteOpen} onOpenChange={setInviteOpen} />}
    </div>
  )
}
