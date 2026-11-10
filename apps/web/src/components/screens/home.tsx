"use client"

import Link from "next/link"
import { BellIcon, CalendarCheckIcon, ClipboardListIcon, GavelIcon, IdCardIcon, ListChecksIcon, MapPinIcon, PlusIcon, RadioIcon, ShirtIcon, UserPlusIcon, WifiOffIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ActivityLog } from "@/components/sport/admin/activity-log"
import { CapacityMeter } from "@/components/sport/admin/capacity-meter"
import { StatTile } from "@/components/sport/admin/stat-tile"
import { NextMatchBanner } from "@/components/sport/banners/next-match-banner"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { SuspensionList } from "@/components/sport/competition/suspension-list"
import { MatchStatusBadge } from "@/components/sport/matches/match-status-badge"
import { TeamCard } from "@/components/sport/teams/team-card"
import { currentRound, formatDate, leagueMatches, me, myNotifications, myPlayerId, myTeamId, playerLeagueStats, standings, teamsOfPlayer, timeAgo, FINISHED } from "@/lib/proto/selectors"
import { useNow, useProto, useToday } from "@/lib/proto/store"
import type { MatchRec, ProtoState } from "@/lib/proto/types"
import { MatchList, Section } from "./common"
import { RequireAuth, ScreenHeader } from "./shell"
import { Onboarding } from "./admin"

function countdown(m: MatchRec, now: number) {
  const [y, mo, d] = m.date.split("-").map(Number) as [number, number, number]
  const [h, mi] = m.time.split(":").map(Number) as [number, number]
  const diff = Math.max(0, new Date(y, mo - 1, d, h, mi).getTime() - now)
  return { days: Math.floor(diff / 86_400_000), hours: Math.floor((diff % 86_400_000) / 3_600_000), minutes: Math.floor((diff % 3_600_000) / 60_000) }
}

function nextMatchOf(state: ProtoState, teamIds: string[]) {
  return state.matches
    .filter((m) => !FINISHED.has(m.status) && (teamIds.includes(m.homeId) || teamIds.includes(m.awayId)))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}

function teamSummary(state: ProtoState, teamId: string) {
  const team = state.teams[teamId]!
  const league = state.leagues.find((l) => l.id === team.leagueId)!
  const rows = standings(state, league.id)
  const idx = rows.findIndex((r) => r.teamId === teamId)
  const row = rows[idx]!
  return {
    team,
    league: league.name,
    modality: league.modality,
    position: idx + 1,
    points: row.pts,
    dg: row.dg,
    coach: team.coach,
    players: team.playerIds.length,
    form: row.form,
    qualify: league.qualify,
  }
}

// ---------------------------------------------------------------- Admin

function AdminHome({ t }: { t: string }) {
  const { state } = useProto()
  const now = useNow(30_000)
  const todays = state.matches.filter((m) => m.date === t).sort((a, b) => a.time.localeCompare(b.time) || a.field.localeCompare(b.field))
  const live = state.matches.filter((m) => m.status === "en-vivo" || m.status === "medio-tiempo")
  const pendingReports = state.matches.filter((m) => m.status === "finalizado")
  const teamsCount = state.leagues.reduce((n, l) => n + l.teamIds.length, 0)
  const toValidate = Object.values(state.players).filter((p) => p.status === "pendiente").length
  const overdue = state.payments.filter((p) => p.status === "vencido")

  return (
    <>
      <ScreenHeader
        title={`Hola, ${me(state)?.name.split(" ")[0] ?? ""}`}
        description={formatDate(t)}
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
          <StatTile label="Partidos hoy" value={todays.length} note={`${new Set(todays.map((m) => m.field)).size} canchas`} icon={CalendarCheckIcon} tone="brand" />
          <StatTile label="En vivo" value={live.length} note={live.length ? live.map((m) => m.field).join(", ") : "Ninguno ahora"} icon={RadioIcon} />
          <StatTile label="Equipos" value={teamsCount} note={`En ${state.leagues.length} ligas`} icon={ShirtIcon} />
          <StatTile label="Cédulas sin cerrar" value={pendingReports.length} note={pendingReports.length ? "Firma pendiente del árbitro" : "Todo al día"} icon={ClipboardListIcon} tone={pendingReports.length ? "alert" : "default"} />
        </div>

        {pendingReports.length > 0 && (
          <NoticeBar tone="urgente" action={<Button size="sm" variant="outline" className="border-current bg-transparent" render={<Link href={`/partidos/${pendingReports[0]!.id}?tab=cedula`} />} nativeButton={false}>Revisar</Button>}>
            {pendingReports.length === 1 ? "Hay 1 partido terminado sin cédula firmada." : `Hay ${pendingReports.length} partidos terminados sin cédula firmada.`}
          </NoticeBar>
        )}
        {toValidate > 0 && (
          <NoticeBar tone="info" action={<Button size="sm" variant="outline" render={<Link href="/admin/usuarios?tab=validar" />} nativeButton={false}>Validar</Button>}>
            {toValidate === 1 ? "1 jugador espera validación de su registro." : `${toValidate} jugadores esperan validación de su registro.`}
          </NoticeBar>
        )}
        {state.config.modules.pagos && overdue.length > 0 && (
          <NoticeBar tone="urgente" action={<Button size="sm" variant="outline" className="border-current bg-transparent" render={<Link href="/admin/pagos?estado=vencido" />} nativeButton={false}>Ver pagos</Button>}>
            {overdue.length === 1 ? `${state.teams[overdue[0]!.teamId]?.name} tiene un pago vencido.` : `${overdue.length} pagos vencidos.`}
          </NoticeBar>
        )}

        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <Section title="Partidos de hoy" action={<Link href="/en-vivo" className="text-sm font-medium text-brand hover:underline">Ver en vivo</Link>}>
            <MatchList matches={todays} empty={<p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Hoy no hay partidos programados.</p>} />
          </Section>
          <div className="space-y-8">
            <Section title="Ligas">
              <div className="space-y-3">
                {state.leagues.map((l) => {
                  const cr = currentRound(state, l.id)
                  const done = leagueMatches(state, l.id).filter((m) => m.phase === "regular" && FINISHED.has(m.status)).length
                  const total = leagueMatches(state, l.id).filter((m) => m.phase === "regular").length
                  return (
                    <Link key={l.id} href={`/ligas/${l.id}`} className="block rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                      <div className="mb-3 flex items-center gap-2">
                        <ModalityBadge modality={l.modality} />
                        <span className="font-display text-xl font-extrabold">{l.name}</span>
                      </div>
                      <CapacityMeter taken={done} total={total} label={`Jornada ${cr} de ${l.totalRounds}, partidos jugados`} note={done >= total ? (l.champion ? "Temporada terminada" : "Fase regular terminada: toca liguilla") : `${total - done} partidos por jugar`} />
                    </Link>
                  )
                })}
              </div>
            </Section>
            <Section title="Actividad reciente">
              <ActivityLog items={state.activity.slice(0, 5).map((a) => ({ ...a, when: timeAgo(a.at, now) }))} />
            </Section>
          </div>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Árbitro

function RefereeHome({ t }: { t: string }) {
  const { state } = useProto()
  const mine = state.matches
    .filter((m) => m.refereeId === state.userId && !FINISHED.has(m.status) && m.date >= t)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const todayMine = mine.filter((m) => m.date === t)
  const later = mine.filter((m) => m.date > t).slice(0, 5)
  const toSign = state.matches.filter((m) => m.refereeId === state.userId && m.status === "finalizado")

  return (
    <>
      <ScreenHeader title="Mis partidos" description={`${me(state)?.name}, árbitro. ${formatDate(t)}.`} />
      <div className="space-y-8">
        <NoticeBar tone="info">
          <span className="inline-flex items-center gap-1.5">
            <WifiOffIcon className="size-4" /> Si pierdes señal en la cancha, sigue registrando: el resultado se envía al reconectar.
          </span>
        </NoticeBar>
        {toSign.length > 0 && (
          <Section title="Cédulas por firmar">
            <MatchList matches={toSign} hrefFor={(m) => `/partidos/${m.id}/arbitro`} />
          </Section>
        )}
        <Section title="Hoy">
          {todayMine.length === 0 ? (
            <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No tienes partidos asignados hoy.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {todayMine.map((m) => {
                const home = state.teams[m.homeId]!
                const away = state.teams[m.awayId]!
                const league = state.leagues.find((l) => l.id === m.leagueId)!
                const started = m.status === "en-vivo" || m.status === "medio-tiempo"
                return (
                  <article key={m.id} className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-3xl font-black tabular-nums">{m.time}</span>
                      <MatchStatusBadge status={m.status} />
                    </div>
                    <div className="space-y-2">
                      <TeamBadge team={home} size="md" />
                      <TeamBadge team={away} size="md" />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {m.field}. {league.name}, jornada {m.round}.
                    </p>
                    <Button size="lg" className="w-full" render={<Link href={`/partidos/${m.id}/arbitro`} />} nativeButton={false}>
                      <GavelIcon /> {started ? "Continuar registro" : "Registrar partido"}
                    </Button>
                  </article>
                )
              })}
            </div>
          )}
        </Section>
        <Section title="Próximos">
          <MatchList matches={later} empty={<p className="text-sm text-muted-foreground">Sin partidos próximos asignados.</p>} />
        </Section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- DT

function CoachHome() {
  const { state } = useProto()
  const now = useNow(30_000)
  const teamId = myTeamId(state)
  const team = teamId ? state.teams[teamId] : undefined
  if (!teamId || !team) return <ScreenHeader title={`Hola, ${me(state)?.name.split(" ")[0]}`} description="Aún no tienes un equipo asignado. El administrador te lo asigna desde Equipos." />
  const next = nextMatchOf(state, [teamId])[0]
  const summary = teamSummary(state, teamId)
  const suspended = team.playerIds
    .map((pid) => state.players[pid]!)
    .filter((p) => p.status === "suspendido")
    .map((p) => ({ player: p.name, team, reason: "Tarjeta roja", games: p.suspendedGames ?? 1, remaining: p.suspendedGames ?? 1 }))
  const pending = team.playerIds.map((pid) => state.players[pid]!).filter((p) => p.status === "pendiente")

  return (
    <>
      <ScreenHeader title={`Hola, ${me(state)?.name.split(" ")[0]}`} description={`Director técnico de ${team.name}`} />
      <div className="space-y-8">
        {next && (
          <Link href={`/partidos/${next.id}`} className="block">
            <NextMatchBanner
              home={state.teams[next.homeId]!}
              away={state.teams[next.awayId]!}
              day={formatDate(next.date)}
              time={next.time}
              field={next.field}
              countdown={countdown(next, now)}
            />
          </Link>
        )}
        <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
          <Link href={`/equipos/${teamId}`} className="block">
            <TeamCard data={summary} qualifyLimit={summary.qualify} />
          </Link>
          <div className="space-y-6">
            <Section title="Pendientes">
              <div className="grid gap-3 sm:grid-cols-2">
                <Link href={`/equipos/${teamId}?tab=alineacion`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                  <ListChecksIcon className="size-6 text-brand" />
                  <span>
                    <span className="block font-semibold">Armar alineación</span>
                    <span className="text-sm text-muted-foreground">{team.lineup.length ? `${team.lineup.length} titulares elegidos` : "Aún no eliges titulares"}</span>
                  </span>
                </Link>
                <Link href={`/equipos/${teamId}?tab=plantel&invitar=1`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                  <UserPlusIcon className="size-6 text-brand" />
                  <span>
                    <span className="block font-semibold">Invitar jugador</span>
                    <span className="text-sm text-muted-foreground">{team.playerIds.length} en el plantel{pending.length ? `, ${pending.length} por validar` : ""}</span>
                  </span>
                </Link>
              </div>
            </Section>
            <Section title="Suspendidos">
              {suspended.length ? <SuspensionList items={suspended} /> : <p className="text-sm text-muted-foreground">Nadie de tu equipo está suspendido.</p>}
            </Section>
          </div>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Jugador

function PlayerHome() {
  const { state } = useProto()
  const now = useNow(30_000)
  const playerId = myPlayerId(state) ?? ""
  const myTeams = teamsOfPlayer(state, playerId)
  const upcoming = nextMatchOf(state, myTeams.map((t) => t.id))
  const next = upcoming[0]
  const unread = myNotifications(state).filter((n) => n.unread).length

  return (
    <>
      <ScreenHeader title={`Hola, ${me(state)?.name.split(" ")[0]}`} description={`Juegas en ${myTeams.length} ${myTeams.length === 1 ? "equipo" : "equipos"}: ${myTeams.map((t) => t.name).join(" y ")}`} />
      <div className="space-y-8">
        {next && (
          <Link href={`/partidos/${next.id}`} className="block">
            <NextMatchBanner home={state.teams[next.homeId]!} away={state.teams[next.awayId]!} day={formatDate(next.date)} time={next.time} field={next.field} countdown={countdown(next, now)} />
          </Link>
        )}
        <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
          <Section title="Mi agenda" action={<span className="text-sm text-muted-foreground">Todas tus ligas</span>}>
            <MatchList matches={upcoming.slice(0, 6)} />
          </Section>
          <div className="space-y-6">
            <Section title="Mis números">
              <div className="grid grid-cols-2 gap-3">
                {myTeams.map((t) => {
                  const s = playerLeagueStats(state, playerId, t.id)
                  return (
                    <Link key={t.id} href={`/equipos/${t.id}`} className="space-y-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                      <TeamBadge team={t} size="sm" />
                      <p className="font-display text-5xl leading-none font-black text-brand tabular-nums">{s.goles}</p>
                      <p className="text-xs text-muted-foreground">goles en {s.pj} partidos</p>
                    </Link>
                  )
                })}
              </div>
            </Section>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button variant="outline" size="lg" render={<Link href={`/jugadores/${playerId}?tab=credencial`} />} nativeButton={false}>
                <IdCardIcon /> Mi credencial
              </Button>
              <Button variant="outline" size="lg" render={<Link href="/notificaciones" />} nativeButton={false}>
                <BellIcon /> Avisos {unread > 0 && `(${unread})`}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export function HomeScreen() {
  const { state } = useProto()
  const t = useToday()
  if (!t) return null
  return (
    <RequireAuth>
      {state.role === "arbitro" ? <RefereeHome t={t} /> : state.role === "dt" ? <CoachHome /> : state.role === "jugador" ? <PlayerHome /> : <AdminHome t={t} />}
    </RequireAuth>
  )
}
