"use client"

import Link from "next/link"
import { useState } from "react"
import { BellIcon, CalendarCheckIcon, CheckIcon, CircleIcon, ClipboardListIcon, GavelIcon, IdCardIcon, ListChecksIcon, MapPinIcon, PlusIcon, RadioIcon, ShieldCheckIcon, UserPlusIcon, WifiOffIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ActivityLog } from "@/components/sport/admin/activity-log"
import { StatTile } from "@/components/sport/admin/stat-tile"
import { NextMatchBanner } from "@/components/sport/banners/next-match-banner"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { MatchStatusBadge } from "@/components/sport/matches/match-status-badge"
import { isLive, toTeam, uiStatus, useApi, useNotifications, useSession } from "@/lib/api/hooks"
import type { AuditRow, League, MatchListItem, Page, PendingRoster, PlayerDetail, Standings, TeamDetail, UserRow, Venue } from "@/lib/api/types"
import { ACTION_LABELS, Empty, formatDate, MatchList, Section, timeAgo, useNow, useToday } from "./common"
import { RequireAuth, ScreenHeader } from "./shell"

function countdown(date: string | null, time: string | null, now: number) {
  if (!date || !time || !now) return { days: 0, hours: 0, minutes: 0 }
  const diff = Math.max(0, new Date(`${date}T${time}:00`).getTime() - now)
  return { days: Math.floor(diff / 86_400_000), hours: Math.floor((diff % 86_400_000) / 3_600_000), minutes: Math.floor((diff % 3_600_000) / 60_000) }
}

// ---------------------------------------------------------------- primeros pasos (admin)

export function Onboarding() {
  const venues = useApi<Venue[]>(["venues"], "/venues")
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  const refs = useApi<Page<UserRow>>(["users", "arbitro"], "/users?role=arbitro")
  if (!venues.data || !leagues.data || !refs.data) return null
  const steps = [
    { done: venues.data.length > 0, label: "Da de alta tu sede y canchas", href: "/sedes" },
    { done: refs.data.items.length > 0, label: "Invita a tus árbitros", href: "/admin/usuarios?invitar=arbitro" },
    { done: leagues.data.length > 0, label: "Crea tu primera liga y su calendario", href: "/admin/nueva-liga" },
  ]
  if (steps.every((s) => s.done)) return null
  return (
    <section className="space-y-3 rounded-2xl bg-brand-soft p-5 ring-1 ring-brand/30">
      <div className="flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold">Primeros pasos</h2>
        <span className="text-sm text-muted-foreground">
          {steps.filter((s) => s.done).length} de {steps.length}
        </span>
      </div>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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

function AdminHome({ name, today }: { name: string; today: string }) {
  const now = useNow(60_000)
  const day = useApi<MatchListItem[]>(["matches", "day", today], `/matches?date=${today}`)
  const toSign = useApi<MatchListItem[]>(["matches", "to-sign"], "/matches?status=finalizado")
  const pending = useApi<PendingRoster[]>(["pending"], "/rosters/pending")
  const audit = useApi<{ items: AuditRow[] }>(["audit", "recent"], "/audit?limit=6")
  const leagues = useApi<League[]>(["leagues"], "/leagues")
  const matches = day.data ?? []
  const live = matches.filter((m) => isLive(m.status))
  const validate = (pending.data ?? []).filter((p) => p.hasAccount).length
  return (
    <>
      <ScreenHeader
        title={`Hola, ${name}`}
        description={formatDate(today)}
        actions={
          <>
            <Button variant="outline" render={<Link href="/sedes" />} nativeButton={false}>
              <MapPinIcon /> Ocupación de canchas
            </Button>
            <Button render={<Link href="/admin/nueva-liga" />} nativeButton={false}>
              <PlusIcon /> Nueva liga
            </Button>
          </>
        }
      />
      <div className="space-y-8">
        <Onboarding />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Partidos hoy" value={matches.length} note={`${new Set(matches.map((m) => m.field)).size} canchas`} icon={CalendarCheckIcon} tone="brand" />
          <StatTile label="En vivo" value={live.length} note={live.length ? live.map((m) => m.field).join(", ") : "Ninguno ahora"} icon={RadioIcon} />
          <StatTile label="Ligas" value={leagues.data?.length ?? 0} note="activas" icon={ListChecksIcon} />
          <StatTile label="Cédulas sin firmar" value={toSign.data?.length ?? 0} note={toSign.data?.length ? "Partidos terminados" : "Todo al día"} icon={ClipboardListIcon} tone={toSign.data?.length ? "alert" : "default"} />
        </div>
        {(toSign.data?.length ?? 0) > 0 && (
          <NoticeBar tone="urgente" action={<Button size="sm" variant="outline" className="border-current bg-transparent" render={<Link href={`/partidos/${toSign.data![0]!.id}/arbitro`} />} nativeButton={false}>Revisar</Button>}>
            {toSign.data!.length === 1 ? "Hay 1 partido terminado sin cédula firmada." : `Hay ${toSign.data!.length} partidos terminados sin cédula firmada.`}
          </NoticeBar>
        )}
        {validate > 0 && (
          <NoticeBar tone="info" action={<Button size="sm" variant="outline" render={<Link href="/admin/usuarios?tab=validar" />} nativeButton={false}>Validar</Button>}>
            {validate === 1 ? "1 jugador espera validación de su registro." : `${validate} jugadores esperan validación de su registro.`}
          </NoticeBar>
        )}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Section title="Partidos de hoy" action={<Link href="/en-vivo" className="text-sm font-medium text-brand hover:underline">Ver en vivo</Link>}>
            <MatchList matches={matches} empty={<Empty>Hoy no hay partidos programados.</Empty>} />
          </Section>
          <Section title="Actividad reciente" action={<Link href="/admin/bitacora" className="text-sm font-medium text-brand hover:underline">Bitácora</Link>}>
            <ActivityLog items={(audit.data?.items ?? []).map((a) => ({ who: a.who ?? "Sistema", action: ACTION_LABELS[a.action] ?? a.action.replaceAll("_", " "), detail: a.reason ?? "", when: now ? timeAgo(a.at, now) : "" }))} />
          </Section>
        </div>
      </div>
    </>
  )
}

/** Fecha YYYY-MM-DD más n días. */
const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** Árbitro: sus partidos. Capturista: todos los partidos (puede registrar cualquiera). */
function RefereeHome({ name, today, capturista }: { name: string; today: string; capturista: boolean }) {
  // Siempre con rango: sin él la API manda solo los 300 partidos más antiguos y, con la historia, se pierden los de hoy
  const agenda = useApi<MatchListItem[]>(["matches", "mine", "agenda", today], `/matches?mine=true&from=${today}&to=${plusDays(today, 30)}`)
  const signing = useApi<MatchListItem[]>(["matches", "mine", "por-firmar"], "/matches?mine=true&status=finalizado")
  const all = agenda.data ?? []
  const todays = all.filter((m) => m.date === today && !["validado", "forfeit", "cancelado"].includes(m.status))
  const later = all.filter((m) => m.date && m.date > today && ["programado", "reprogramado"].includes(m.status)).slice(0, 6)
  const toSign = signing.data ?? []
  return (
    <>
      <ScreenHeader title={capturista ? "Partidos" : "Mis partidos"} description={`${name}, ${capturista ? "capturista" : "árbitro"}. ${formatDate(today)}.`} />
      <div className="space-y-8">
        <NoticeBar tone="info">
          <span className="inline-flex items-center gap-1.5">
            <WifiOffIcon className="size-4" /> Si pierdes señal, vuelve a tocar el evento: no se duplica.
          </span>
        </NoticeBar>
        {toSign.length > 0 && (
          <Section title="Cédulas por firmar">
            <MatchList matches={toSign} hrefFor={(m) => `/partidos/${m.id}/arbitro`} />
          </Section>
        )}
        <Section title="Hoy">
          {todays.length === 0 ? (
            <Empty>{capturista ? "No hay partidos hoy." : "No tienes partidos asignados hoy."}</Empty>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {todays.map((m) => (
                <article key={m.id} className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-3xl font-black tabular-nums">{m.time}</span>
                    <MatchStatusBadge status={uiStatus(m.status)} />
                  </div>
                  <div className="space-y-2">
                    <TeamBadge team={toTeam(m.home)} size="md" />
                    <TeamBadge team={toTeam(m.away)} size="md" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {m.field}. {m.league}, jornada {m.round}.
                  </p>
                  <Button size="lg" className="w-full" render={<Link href={`/partidos/${m.id}/arbitro`} />} nativeButton={false}>
                    <GavelIcon /> {isLive(m.status) ? "Continuar registro" : "Registrar partido"}
                  </Button>
                </article>
              ))}
            </div>
          )}
        </Section>
        <Section title="Próximos">
          <MatchList matches={later} empty={<Empty>{capturista ? "Sin partidos próximos." : "Sin partidos próximos asignados."}</Empty>} />
        </Section>
      </div>
    </>
  )
}

/** Un chip por equipo del DT (cada uno pide su nombre; la consulta se comparte con la ficha del equipo). */
function TeamChip({ teamId, on, onClick }: { teamId: string; on: boolean; onClick: () => void }) {
  const team = useApi<TeamDetail>(["team", teamId], `/teams/${teamId}`)
  const current = team.data?.seasons.find((s) => s.seasonStatus !== "cerrada" && s.status === "inscrito")
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("rounded-full px-3 py-1.5 text-left text-sm ring-1 ring-foreground/15", on ? "bg-foreground text-background" : "hover:bg-muted")}>
      <span className="font-semibold">{team.data?.name ?? "…"}</span>
      {current && <span className={cn("ml-1 text-xs", on ? "opacity-80" : "text-muted-foreground")}>· {current.league}</span>}
    </button>
  )
}

/** DT con varios equipos (en la misma liga o en ligas distintas): elige cuál ver. */
function CoachTeams({ name, teamIds }: { name: string; teamIds: string[] }) {
  const [teamId, setTeamId] = useState(teamIds[0]!)
  return (
    <>
      {teamIds.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Tus equipos">
          {teamIds.map((id) => (
            <TeamChip key={id} teamId={id} on={id === teamId} onClick={() => setTeamId(id)} />
          ))}
        </div>
      )}
      <CoachHome key={teamId} name={name} teamId={teamId} />
    </>
  )
}

function CoachHome({ name, teamId }: { name: string; teamId: string }) {
  const now = useNow(30_000)
  const team = useApi<TeamDetail>(["team", teamId], `/teams/${teamId}`)
  const current = team.data?.seasons.find((s) => s.seasonStatus !== "cerrada" && s.status === "inscrito")
  const matches = useApi<MatchListItem[]>(["matches", "team", current?.id], current ? `/matches?seasonTeamId=${current.id}` : null)
  const table = useApi<Standings>(["standings", current?.seasonId], current ? `/seasons/${current.seasonId}/standings` : null)
  const next = (matches.data ?? []).find((m) => ["programado", "reprogramado"].includes(m.status) && m.date)
  const row = table.data?.rows.find((r) => r.teamId === current?.id)
  const roster = team.data?.roster ?? []
  const suspended = roster.filter((p) => p.status === "suspendido")
  const pending = roster.filter((p) => p.status === "pendiente")
  return (
    <>
      <ScreenHeader title={`Hola, ${name}`} description={team.data ? `Director técnico de ${team.data.name}` : ""} />
      <div className="space-y-8">
        {next && (
          <Link href={`/partidos/${next.id}`} className="block">
            <NextMatchBanner home={toTeam(next.home)} away={toTeam(next.away)} day={formatDate(next.date)} time={next.time ?? ""} field={next.field ?? ""} countdown={countdown(next.date, next.time, now)} />
          </Link>
        )}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.3fr]">
          <Link href={`/equipos/${teamId}`} className="block space-y-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10 hover:ring-brand">
            {team.data && <TeamBadge team={{ id: team.data.id, name: team.data.name, short: team.data.short, primary: team.data.primaryColor, secondary: team.data.secondaryColor }} size="lg" />}
            <p className="text-sm text-muted-foreground">{current?.league}</p>
            <dl className="grid grid-cols-3 gap-2">
              {[
                ["Posición", row ? `${row.position}°` : "–"],
                ["Puntos", row?.pts ?? "–"],
                ["Jugadores", roster.length],
              ].map(([l, v]) => (
                <div key={l as string}>
                  <dd className="font-display text-4xl leading-none font-black">{v}</dd>
                  <dt className="text-xs text-muted-foreground">{l}</dt>
                </div>
              ))}
            </dl>
          </Link>
          <div className="space-y-6">
            <Section title="Pendientes">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {next ? (
                  <Link href={`/equipos/${teamId}?tab=alineacion`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                    <ListChecksIcon className="size-6 text-brand" />
                    <span>
                      <span className="block font-semibold">Armar alineación</span>
                      <span className="text-sm text-muted-foreground">
                        {next.home.name} vs {next.away.name}, {formatDate(next.date)}
                      </span>
                    </span>
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl bg-muted/40 p-4 text-sm text-muted-foreground">
                    <ListChecksIcon className="size-6" />
                    Sin partidos próximos en esta temporada.
                  </div>
                )}
                <Link href={`/equipos/${teamId}?tab=plantel&invitar=1`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                  <UserPlusIcon className="size-6 text-brand" />
                  <span>
                    <span className="block font-semibold">Agregar jugador</span>
                    <span className="text-sm text-muted-foreground">
                      {roster.length} en el plantel{pending.length ? `, ${pending.length} por validar` : ""}
                    </span>
                  </span>
                </Link>
              </div>
            </Section>
            <Section title="Suspendidos">{suspended.length ? <ul className="space-y-1 text-sm">{suspended.map((p) => <li key={p.id}>#{p.number} {p.name}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nadie de tu equipo está suspendido.</p>}</Section>
          </div>
        </div>
      </div>
    </>
  )
}

function PlayerHome({ name, playerId }: { name: string; playerId: string }) {
  const now = useNow(30_000)
  const player = useApi<PlayerDetail>(["player", playerId], `/players/${playerId}`)
  const mine = useApi<MatchListItem[]>(["matches", "mine"], "/matches?mine=true&status=programado,reprogramado,en_vivo,medio_tiempo")
  const notes = useNotifications(true)
  const upcoming = (mine.data ?? []).filter((m) => m.date)
  const next = upcoming[0]
  return (
    <>
      <ScreenHeader title={`Hola, ${name}`} description={player.data ? `Juegas en ${player.data.teams.map((t) => t.team).join(" y ")}` : ""} />
      <div className="space-y-8">
        {player.data?.teams.some((t) => t.status === "pendiente") && <NoticeBar tone="info">Tu registro está por validar: el administrador revisa tu foto antes de tu primer partido.</NoticeBar>}
        {next && (
          <Link href={`/partidos/${next.id}`} className="block">
            <NextMatchBanner home={toTeam(next.home)} away={toTeam(next.away)} day={formatDate(next.date)} time={next.time ?? ""} field={next.field ?? ""} countdown={countdown(next.date, next.time, now)} />
          </Link>
        )}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.3fr_1fr]">
          <Section title="Mi agenda" action={<span className="text-sm text-muted-foreground">Todas tus ligas</span>}>
            <MatchList matches={upcoming.slice(0, 6)} empty={<Empty>Sin partidos próximos.</Empty>} />
          </Section>
          <div className="space-y-6">
            <Section title="Mis números">
              <div className="grid grid-cols-2 gap-3">
                {(player.data?.teams ?? []).map((t) => {
                  const s = player.data!.stats.find((x) => x.seasonTeamId === t.seasonTeamId)
                  return (
                    <Link key={t.seasonTeamId} href={`/equipos/${t.teamId}`} className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                      <TeamBadge team={{ id: t.teamId, name: t.team, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor }} size="sm" />
                      <p className="font-display text-5xl leading-none font-black text-brand tabular-nums">{s?.goals ?? 0}</p>
                      <p className="text-xs text-muted-foreground">goles en {s?.pj ?? 0} partidos</p>
                    </Link>
                  )
                })}
              </div>
            </Section>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button variant="outline" size="lg" render={<Link href={`/jugadores/${playerId}?tab=credencial`} />} nativeButton={false}>
                <IdCardIcon /> Mi credencial
              </Button>
              <Button variant="outline" size="lg" render={<Link href="/notificaciones" />} nativeButton={false}>
                <BellIcon /> Avisos {notes.data?.unread ? `(${notes.data.unread})` : ""}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function Home() {
  const { user, role } = useSession()
  const today = useToday()
  if (!user || !today) return null
  const first = user.name.split(" ")[0]!
  if (role === "arbitro" || role === "asistente") return <RefereeHome name={user.name} today={today} capturista={role === "asistente"} />
  if ((role === "dt" || role === "delegado") && user.teamIds[0]) return <CoachTeams name={first} teamIds={user.teamIds} />
  if (role === "jugador" && user.playerId) return <PlayerHome name={first} playerId={user.playerId} />
  if (role === "admin") return <AdminHome name={first} today={today} />
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <ShieldCheckIcon className="size-10 text-muted-foreground" />
      <p>Tu cuenta aún no tiene equipo asignado.</p>
    </div>
  )
}

export function HomeScreen() {
  return (
    <RequireAuth>
      <Home />
    </RequireAuth>
  )
}
