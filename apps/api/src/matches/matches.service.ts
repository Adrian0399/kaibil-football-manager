import { Inject, Injectable } from "@nestjs/common"
import { and, asc, eq, gt, inArray, isNotNull, isNull, ne, or, sql, type SQL } from "drizzle-orm"
import type { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { SeasonConfig, type CheckIn, type CorrectResult, type ForfeitInput, type LineupInput, type MatchEventInput, type MatchQuery, type MatchStatusChange, type Penalties, type QuickResult } from "@kaibil/contracts"
import { playoffEligible, scoreFromEvents, suspensionsFromMatch } from "@kaibil/domain"
import type { AuthContext } from "../common/auth-context"
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../common/errors"
import type { Executor, Tx } from "../common/db"
import { DB } from "../common/tokens"
import { AuditService } from "../audit/audit.service"
import { NotificationsService } from "../notifications/notifications.service"
import { syncRosterStatus } from "../competition/roster-status"

type EventIn = z.infer<typeof MatchEventInput>
const LIVE = ["en_vivo", "medio_tiempo"] as const
const CLOSED = ["validado", "forfeit", "cancelado"] as const
/** Un mes de una sede grande ronda 700 partidos; una temporada de 24 equipos a doble vuelta, 560. */
const SCOPED_LIMIT = 2000
const OPEN_LIMIT = 300
const tz = sql`(select timezone from instance_config limit 1)`
const localDate = sql<string>`to_char(${s.matches.startsAt} at time zone ${tz}, 'YYYY-MM-DD')`
const localTime = sql<string>`to_char(${s.matches.startsAt} at time zone ${tz}, 'HH24:MI')`

@Injectable()
export class MatchesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- carga y permisos

  private async load(db: Executor, id: string, lock = false) {
    const q = db.select().from(s.matches).where(eq(s.matches.id, id))
    const [match] = lock ? await q.for("update") : await q
    if (!match) throw notFound("ese partido")
    const [season] = await db.select().from(s.seasons).where(eq(s.seasons.id, match.seasonId))
    const [round] = await db.select().from(s.rounds).where(eq(s.rounds.id, match.roundId))
    const [inst] = await db.select({ modules: s.instanceConfig.modules, fees: s.instanceConfig.fees }).from(s.instanceConfig)
    return { match, season: season!, round: round!, config: SeasonConfig.parse(season!.config), instance: inst! }
  }

  /** Captura: admin, capturista o un árbitro asignado a este partido. */
  private async assertCaptor(db: Executor, actor: AuthContext, matchId: string) {
    if (actor.role === "admin" || actor.role === "asistente") return
    if (actor.role !== "arbitro") throw forbidden("Solo el árbitro asignado registra este partido")
    const [r] = await db
      .select()
      .from(s.matchReferees)
      .where(and(eq(s.matchReferees.matchId, matchId), eq(s.matchReferees.userId, actor.userId)))
    if (!r) throw forbidden("Solo el árbitro asignado registra este partido")
  }

  private side(match: { homeId: string; awayId: string }, seasonTeamId: string): "home" | "away" {
    if (seasonTeamId === match.homeId) return "home"
    if (seasonTeamId === match.awayId) return "away"
    throw badRequest("equipo_invalido", "Ese equipo no juega este partido")
  }

  /**
   * Jugadores que pueden jugar hoy por equipo: alta vigente y validada, sin suspensión activa, no lesionados.
   * En liguilla, además, con el mínimo de partidos asistidos en fase regular (decisión 8).
   */
  async eligible(db: Executor, seasonTeamId: string, opts: { playoff: boolean; minAttendance: number }) {
    const rows = await db
      .select({
        playerId: s.rosters.playerId,
        name: s.players.name,
        number: s.rosters.number,
        status: s.rosters.status,
        photoFileId: s.players.photoFileId,
        suspended: sql<boolean>`exists (select 1 from ${s.sanctions} x where x.player_id = ${s.rosters}.player_id and x.season_id = ${s.rosters}.season_id and x.remaining > 0 and x.lifted_at is null)`,
        attended: sql<number>`(select count(*)::int from ${s.lineups} l join ${s.matches} m on m.id = l.match_id join ${s.rounds} r on r.id = m.round_id where l.player_id = ${s.rosters}.player_id and l.season_team_id = ${s.rosters}.season_team_id and l.checked_in and r.phase = 'regular')`,
      })
      .from(s.rosters)
      .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
      .where(and(eq(s.rosters.seasonTeamId, seasonTeamId), isNull(s.rosters.leftAt)))
      .orderBy(asc(s.rosters.number))
    return rows.map((r) => {
      const reason =
        r.status === "pendiente" ? "Registro sin validar" : r.suspended || r.status === "suspendido" ? "Suspendido" : r.status === "lesionado" ? "Lesionado" : opts.playoff && !playoffEligible(r.attended, opts.minAttendance) ? `Asistió a ${r.attended} de ${opts.minAttendance} partidos requeridos` : null
      return { playerId: r.playerId, name: r.name, number: r.number, photoUrl: r.photoFileId ? `/files/${r.photoFileId}` : null, attended: r.attended, eligible: !reason, reason }
    })
  }

  private async teamName(db: Executor, seasonTeamId: string) {
    const [t] = await db
      .select({ name: sql<string>`coalesce(${s.seasonTeams.displayName}, ${s.teams.name})` })
      .from(s.seasonTeams)
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(eq(s.seasonTeams.id, seasonTeamId))
    return t?.name ?? ""
  }

  /** Cuentas a avisar de un equipo: cuerpo técnico y jugadores con cuenta. */
  private async teamUsers(db: Executor, seasonTeamIds: string[]) {
    const staff = await db
      .select({ userId: s.teamStaff.userId })
      .from(s.teamStaff)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId))
      .where(inArray(s.seasonTeams.id, seasonTeamIds))
    const players = await db
      .select({ userId: s.players.userId })
      .from(s.rosters)
      .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
      .where(and(inArray(s.rosters.seasonTeamId, seasonTeamIds), isNull(s.rosters.leftAt), isNotNull(s.players.userId)))
    return [...staff.map((x) => x.userId), ...players.map((x) => x.userId!)]
  }

  // ---------------------------------------------------------------- lectura

  async list(q: z.infer<typeof MatchQuery>, viewer?: AuthContext) {
    // Acotada (un día, un rango de hasta 62 días, una temporada o un equipo): todo lo que cabe ahí.
    // Sin acotar: solo los primeros, para no mandar la historia completa.
    const scoped = !!(q.date || (q.from && q.to) || q.seasonId || q.seasonTeamId)
    const where: SQL[] = []
    if (q.date) where.push(sql`${localDate} = ${q.date}`)
    if (q.from) where.push(sql`${localDate} >= ${q.from}`)
    if (q.to) where.push(sql`${localDate} <= ${q.to}`)
    if (q.leagueId) where.push(eq(s.seasons.leagueId, q.leagueId))
    if (q.seasonId) where.push(eq(s.matches.seasonId, q.seasonId))
    if (q.seasonTeamId) where.push(or(eq(s.matches.homeId, q.seasonTeamId), eq(s.matches.awayId, q.seasonTeamId))!)
    if (q.status) where.push(inArray(s.matches.status, q.status.split(",") as never))
    if (q.mine === "true") {
      if (!viewer) throw unauthorized()
      if (viewer.role === "arbitro") where.push(sql`exists (select 1 from ${s.matchReferees} mr where mr.match_id = ${s.matches}.id and mr.user_id = ${viewer.userId})`)
      else if (viewer.role === "dt" || viewer.role === "delegado") where.push(sql`exists (select 1 from ${s.seasonTeams} st join ${s.teamStaff} ts on ts.team_id = st.team_id where st.id in (${s.matches}.home_id, ${s.matches}.away_id) and ts.user_id = ${viewer.userId})`)
      else if (viewer.role === "jugador")
        where.push(sql`exists (select 1 from ${s.rosters} r join ${s.players} p on p.id = r.player_id where r.season_team_id in (${s.matches}.home_id, ${s.matches}.away_id) and r.left_at is null and p.user_id = ${viewer.userId})`)
    }
    // Solo temporadas públicas, salvo con sesión
    if (!viewer) where.push(sql`coalesce((${s.seasons.config}->>'public')::boolean, true)`)
    type T = { id: string; name: string; short: string; primaryColor: string; secondaryColor: string }
    const team = (col: "home_id" | "away_id") =>
      sql<T>`(select json_build_object('id', st.id, 'name', coalesce(st.display_name, t.name), 'short', t.short, 'primaryColor', t.primary_color, 'secondaryColor', t.secondary_color) from ${s.seasonTeams} st join ${s.teams} t on t.id = st.team_id where st.id = ${sql.raw(`"matches"."${col}"`)})`
    const home = team("home_id")
    const away = team("away_id")
    return this.db
      .select({ id: s.matches.id, seasonId: s.matches.seasonId, leagueId: s.leagues.id, league: s.leagues.name, round: s.rounds.number, phase: s.rounds.phase, homeId: s.matches.homeId, awayId: s.matches.awayId, home, away, date: localDate, time: localTime, field: s.fields.name, status: s.matches.status, period: s.matches.period, periodStartedAt: s.matches.periodStartedAt, homeGoals: s.matches.homeGoals, awayGoals: s.matches.awayGoals })
      .from(s.matches)
      .innerJoin(s.seasons, eq(s.seasons.id, s.matches.seasonId))
      .innerJoin(s.leagues, eq(s.leagues.id, s.seasons.leagueId))
      .innerJoin(s.rounds, eq(s.rounds.id, s.matches.roundId))
      .leftJoin(s.fields, eq(s.fields.id, s.matches.fieldId))
      .where(where.length ? and(...where) : undefined)
      .orderBy(asc(s.matches.startsAt))
      .limit(scoped ? SCOPED_LIMIT : OPEN_LIMIT)
  }

  async get(id: string, viewer?: AuthContext) {
    const { match, season, round, config } = await this.load(this.db, id)
    if (!config.public && !viewer) throw unauthorized()
    const [where] = await this.db
      .select({ date: localDate, time: localTime, field: s.fields.name, venue: s.venues.name, venueId: s.venues.id })
      .from(s.matches)
      .leftJoin(s.fields, eq(s.fields.id, s.matches.fieldId))
      .leftJoin(s.venues, eq(s.venues.id, s.fields.venueId))
      .where(eq(s.matches.id, id))
    const events = await this.db
      .select({ id: s.matchEvents.id, type: s.matchEvents.type, minute: s.matchEvents.minute, seasonTeamId: s.matchEvents.seasonTeamId, playerId: s.matchEvents.playerId, player: s.players.name, relatedPlayerId: s.matchEvents.relatedPlayerId, syncId: s.matchEvents.syncId })
      .from(s.matchEvents)
      .leftJoin(s.players, eq(s.players.id, s.matchEvents.playerId))
      .where(and(eq(s.matchEvents.matchId, id), isNull(s.matchEvents.voidedAt)))
      .orderBy(sql`${s.matchEvents.minute} nulls last`, asc(s.matchEvents.createdAt))
    const lineups = await this.db
      .select({ seasonTeamId: s.lineups.seasonTeamId, playerId: s.lineups.playerId, name: s.players.name, number: s.lineups.number, starter: s.lineups.starter, checkedIn: s.lineups.checkedIn, formation: s.lineups.formation })
      .from(s.lineups)
      .innerJoin(s.players, eq(s.players.id, s.lineups.playerId))
      .where(eq(s.lineups.matchId, id))
      .orderBy(asc(s.lineups.number))
    const referees = await this.db.select({ userId: s.users.id, name: s.users.name, role: s.matchReferees.role }).from(s.matchReferees).innerJoin(s.users, eq(s.users.id, s.matchReferees.userId)).where(eq(s.matchReferees.matchId, id))
    const canCapture = viewer ? await this.assertCaptor(this.db, viewer, id).then(() => true, () => false) : false
    return {
      ...match,
      ...where,
      round: round.number,
      phase: round.phase,
      seasonName: season.name,
      home: { id: match.homeId, name: await this.teamName(this.db, match.homeId) },
      away: { id: match.awayId, name: await this.teamName(this.db, match.awayId) },
      halfMinutes: config.match.halfMinutes,
      events,
      lineups,
      referees,
      canCapture,
      ...(canCapture
        ? {
            eligible: {
              home: await this.eligible(this.db, match.homeId, { playoff: round.phase !== "regular", minAttendance: config.playoffs.minAttendance }),
              away: await this.eligible(this.db, match.awayId, { playoff: round.phase !== "regular", minAttendance: config.playoffs.minAttendance }),
            },
          }
        : {}),
    }
  }

  // ---------------------------------------------------------------- antes del partido

  /** El DT propone titulares y formación de su equipo. */
  async setLineup(actor: AuthContext, matchId: string, input: z.infer<typeof LineupInput>) {
    await this.db.transaction(async (tx) => {
      const { match, round, config } = await this.load(tx, matchId, true)
      this.side(match, input.seasonTeamId)
      if (!["programado", "reprogramado"].includes(match.status)) throw conflict("partido_iniciado", "La alineación se registra antes del partido")
      if (actor.role !== "admin") {
        const [own] = await tx
          .select()
          .from(s.teamStaff)
          .innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId))
          .where(and(eq(s.seasonTeams.id, input.seasonTeamId), eq(s.teamStaff.userId, actor.userId)))
        if (!own) throw forbidden("Solo el cuerpo técnico del equipo")
      }
      const ok = await this.eligible(tx, input.seasonTeamId, { playoff: round.phase !== "regular", minAttendance: config.playoffs.minAttendance })
      const bad = input.starters.map((id) => ok.find((p) => p.playerId === id)).filter((p) => !p?.eligible)
      if (bad.length) throw badRequest("jugador_no_elegible", `No pueden jugar: ${bad.map((p) => (p ? `${p.name} (${p.reason})` : "jugador de otro equipo")).join(", ")}`)
      await tx.delete(s.lineups).where(and(eq(s.lineups.matchId, matchId), eq(s.lineups.seasonTeamId, input.seasonTeamId), eq(s.lineups.checkedIn, false)))
      if (input.starters.length)
        await tx
          .insert(s.lineups)
          .values(input.starters.map((playerId) => ({ matchId, playerId, seasonTeamId: input.seasonTeamId, number: ok.find((p) => p.playerId === playerId)!.number, starter: true, formation: input.formation ?? null })))
          .onConflictDoUpdate({ target: [s.lineups.matchId, s.lineups.playerId], set: { starter: true, formation: input.formation ?? null } })
    })
  }

  /** Pase de lista: solo jugadores elegibles (ROADMAP 4.11, bloqueo automático en la cédula). */
  async checkIn(actor: AuthContext, matchId: string, input: z.infer<typeof CheckIn>) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match, round, config } = await this.load(tx, matchId, true)
      this.side(match, input.seasonTeamId)
      if ((CLOSED as readonly string[]).includes(match.status) || match.signedAt) throw conflict("partido_cerrado", "El partido ya se cerró")
      const ok = await this.eligible(tx, input.seasonTeamId, { playoff: round.phase !== "regular", minAttendance: config.playoffs.minAttendance })
      const bad = input.playerIds.map((id) => ok.find((p) => p.playerId === id)).filter((p) => !p?.eligible)
      if (bad.length) throw badRequest("jugador_no_elegible", `No pueden jugar: ${bad.map((p) => (p ? `${p.name} (${p.reason})` : "jugador de otro equipo")).join(", ")}`)
      await tx
        .update(s.lineups)
        .set({ checkedIn: false, checkedInAt: null })
        .where(and(eq(s.lineups.matchId, matchId), eq(s.lineups.seasonTeamId, input.seasonTeamId)))
      if (input.playerIds.length)
        await tx
          .insert(s.lineups)
          .values(input.playerIds.map((playerId) => ({ matchId, playerId, seasonTeamId: input.seasonTeamId, number: ok.find((p) => p.playerId === playerId)!.number, checkedIn: true, checkedInAt: new Date() })))
          .onConflictDoUpdate({ target: [s.lineups.matchId, s.lineups.playerId], set: { checkedIn: true, checkedInAt: new Date() } })
      return { present: input.playerIds.length, minPlayers: config.match.minPlayers }
    })
  }

  // ---------------------------------------------------------------- reloj

  async start(actor: AuthContext, matchId: string, period: "1T" | "2T") {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match, config } = await this.load(tx, matchId, true)
      if (period === "1T") {
        if (!["programado", "reprogramado"].includes(match.status)) throw conflict("estado_invalido", "El partido ya empezó")
        for (const team of [match.homeId, match.awayId]) {
          const n = await tx.$count(s.lineups, and(eq(s.lineups.matchId, matchId), eq(s.lineups.seasonTeamId, team), eq(s.lineups.checkedIn, true)))
          if (n < config.match.minPlayers) throw conflict("faltan_jugadores", `${await this.teamName(tx, team)} tiene ${n} presentes; el mínimo es ${config.match.minPlayers}`)
        }
      } else if (match.status !== "medio_tiempo") throw conflict("estado_invalido", "El segundo tiempo empieza tras el medio tiempo")
      await tx.update(s.matches).set({ status: "en_vivo", period, periodStartedAt: new Date(), version: match.version + 1 }).where(eq(s.matches.id, matchId))
      if (period === "1T") await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: "inicio_partido" })
      return { status: "en_vivo", period }
    })
  }

  async halftime(actor: AuthContext, matchId: string) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match } = await this.load(tx, matchId, true)
      if (match.status !== "en_vivo" || match.period !== "1T") throw conflict("estado_invalido", "El medio tiempo es al terminar el primer tiempo")
      await tx.update(s.matches).set({ status: "medio_tiempo", period: "MT", periodStartedAt: null, version: match.version + 1 }).where(eq(s.matches.id, matchId))
      return { status: "medio_tiempo" }
    })
  }

  async finish(actor: AuthContext, matchId: string) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match } = await this.load(tx, matchId, true)
      if (match.status !== "en_vivo" || match.period !== "2T") throw conflict("estado_invalido", "El partido termina en el segundo tiempo")
      await tx.update(s.matches).set({ status: "finalizado", period: "fin", periodStartedAt: null, version: match.version + 1 }).where(eq(s.matches.id, matchId))
      return { status: "finalizado" }
    })
  }

  // ---------------------------------------------------------------- eventos

  /** Valida un evento contra las reglas de la temporada y los presentes. */
  private async checkEvent(tx: Executor, ctx: Awaited<ReturnType<MatchesService["load"]>>, e: Omit<EventIn, "minute">, requireCheckIn: boolean) {
    this.side(ctx.match, e.seasonTeamId)
    if (e.type === "azul" && !ctx.config.discipline.blueCard.enabled) throw badRequest("tarjeta_azul_inactiva", "Esta liga no usa tarjeta azul")
    if (e.type === "mvp" && !ctx.config.stats.mvp) throw badRequest("mvp_inactivo", "Esta liga no registra jugador del partido")
    if (e.type !== "mvp" && !e.playerId) throw badRequest("falta_jugador", "Elige al jugador")
    if (e.relatedPlayerId && e.type === "gol" && !ctx.config.stats.assists) throw badRequest("asistencias_inactivas", "Esta liga no registra asistencias")
    for (const pid of [e.playerId, e.relatedPlayerId].filter(Boolean) as string[]) {
      const [r] = await tx
        .select({ id: s.rosters.id })
        .from(s.rosters)
        .where(and(eq(s.rosters.playerId, pid), eq(s.rosters.seasonTeamId, e.seasonTeamId), isNull(s.rosters.leftAt)))
      if (!r) throw badRequest("jugador_invalido", "El jugador no es de ese equipo")
      if (requireCheckIn) {
        const n = await tx.$count(s.lineups, and(eq(s.lineups.matchId, ctx.match.id), eq(s.lineups.playerId, pid), eq(s.lineups.checkedIn, true)))
        if (!n) throw badRequest("jugador_ausente", "El jugador no pasó lista")
      }
    }
  }

  /** Marcador derivado de los eventos vigentes (ROADMAP 10.2: los eventos son la fuente de verdad). */
  private async recalcScore(tx: Tx, matchId: string, home: string) {
    const evs = await tx.select({ type: s.matchEvents.type, team: s.matchEvents.seasonTeamId }).from(s.matchEvents).where(and(eq(s.matchEvents.matchId, matchId), isNull(s.matchEvents.voidedAt)))
    const score = scoreFromEvents(evs.map((e) => ({ type: e.type, side: e.team === home ? "home" : "away" })))
    await tx.update(s.matches).set({ homeGoals: score.home, awayGoals: score.away }).where(eq(s.matches.id, matchId))
    return score
  }

  async addEvent(actor: AuthContext, matchId: string, e: EventIn) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      // Reenvío sin internet: el mismo evento no se duplica
      const [dup] = await tx.select().from(s.matchEvents).where(eq(s.matchEvents.syncId, e.syncId))
      if (dup) {
        if (dup.matchId !== matchId) throw conflict("sync_repetido", "Ese identificador ya se usó en otro partido")
        return { event: dup, duplicate: true }
      }
      const ctx = await this.load(tx, matchId, true)
      if (ctx.match.signedAt) throw conflict("partido_cerrado", "La cédula ya está firmada")
      if (!(LIVE as readonly string[]).includes(ctx.match.status) && ctx.match.status !== "finalizado") throw conflict("estado_invalido", "Inicia el partido para registrar eventos")
      await this.checkEvent(tx, ctx, e, true)
      const [ev] = await tx
        .insert(s.matchEvents)
        .values({ matchId, type: e.type, minute: e.minute ?? null, seasonTeamId: e.seasonTeamId, playerId: e.playerId ?? null, relatedPlayerId: e.relatedPlayerId ?? null, syncId: e.syncId, createdBy: actor.userId })
        .returning()
      const score = await this.recalcScore(tx, matchId, ctx.match.homeId)
      await tx.update(s.matches).set({ version: ctx.match.version + 1 }).where(eq(s.matches.id, matchId))
      return { event: ev!, duplicate: false, score }
    })
  }

  /** Deshacer: el evento se anula (no se borra) mientras la cédula no esté firmada. */
  async voidEvent(actor: AuthContext, matchId: string, eventId: string) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match } = await this.load(tx, matchId, true)
      if (match.signedAt) throw conflict("partido_cerrado", "La cédula ya está firmada: pide al administrador una corrección")
      const [ev] = await tx
        .update(s.matchEvents)
        .set({ voidedAt: new Date(), voidedBy: actor.userId })
        .where(and(eq(s.matchEvents.id, eventId), eq(s.matchEvents.matchId, matchId), isNull(s.matchEvents.voidedAt)))
        .returning()
      if (!ev) throw notFound("ese evento")
      return { score: await this.recalcScore(tx, matchId, match.homeId) }
    })
  }

  /**
   * Deshacer del árbitro: anula el último evento REGISTRADO (por hora de captura, no por minuto de juego).
   * Lo resuelve el servidor para que un toque rápido nunca anule un evento anterior por error.
   */
  async undoLast(actor: AuthContext, matchId: string) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const { match } = await this.load(tx, matchId, true)
      if (match.signedAt) throw conflict("partido_cerrado", "La cédula ya está firmada: pide al administrador una corrección")
      const [last] = await tx
        .select({ id: s.matchEvents.id })
        .from(s.matchEvents)
        .where(and(eq(s.matchEvents.matchId, matchId), isNull(s.matchEvents.voidedAt)))
        .orderBy(sql`${s.matchEvents.createdAt} desc`, sql`${s.matchEvents.id} desc`)
        .limit(1)
      if (!last) throw notFound("un evento para deshacer")
      const [ev] = await tx.update(s.matchEvents).set({ voidedAt: new Date(), voidedBy: actor.userId }).where(eq(s.matchEvents.id, last.id)).returning()
      return { event: ev!, score: await this.recalcScore(tx, matchId, match.homeId) }
    })
  }

  private async replaceEvents(tx: Tx, ctx: Awaited<ReturnType<MatchesService["load"]>>, actor: AuthContext, input: z.infer<typeof QuickResult>) {
    for (const e of input.events) await this.checkEvent(tx, ctx, e, false)
    await tx
      .update(s.matchEvents)
      .set({ voidedAt: new Date(), voidedBy: actor.userId })
      .where(and(eq(s.matchEvents.matchId, ctx.match.id), isNull(s.matchEvents.voidedAt)))
    if (input.events.length) {
      await tx.insert(s.matchEvents).values(
        input.events.map((e) => ({ matchId: ctx.match.id, type: e.type, minute: null, seasonTeamId: e.seasonTeamId, playerId: e.playerId ?? null, relatedPlayerId: e.relatedPlayerId ?? null, syncId: e.syncId, createdBy: actor.userId })),
      )
    }
    const score = await this.recalcScore(tx, ctx.match.id, ctx.match.homeId)
    const pens = this.pensFor(ctx, score, input.homePens, input.awayPens)
    await tx.update(s.matches).set({ homePens: pens.home, awayPens: pens.away }).where(eq(s.matches.id, ctx.match.id))
    return { score, pens }
  }

  /** Penales solo cuando hay empate y la liga los usa (bono en fase regular o desempate en liguilla). */
  private pensFor(ctx: Awaited<ReturnType<MatchesService["load"]>>, score: { home: number; away: number }, home?: number, away?: number) {
    if (home === undefined || away === undefined) return { home: null, away: null }
    if (score.home !== score.away) throw badRequest("penales_sin_empate", "Los penales solo se tiran si el partido terminó empatado")
    const regular = ctx.round.phase === "regular"
    const uses = regular ? !!ctx.config.points.shootoutBonus : ctx.config.playoffs.drawTiebreak !== "posicion_tabla"
    if (!uses) throw badRequest("penales_inactivos", regular ? "Esta liga no da punto extra por penales" : "En esta liguilla el empate se decide por la tabla")
    if (home === away) throw badRequest("penales_empatados", "La tanda de penales debe tener ganador")
    return { home, away }
  }

  /** Captura rápida al final (ROADMAP 4.8): reemplaza los eventos y deja el partido finalizado. */
  async quickResult(actor: AuthContext, matchId: string, input: z.infer<typeof QuickResult>) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const ctx = await this.load(tx, matchId, true)
      if (ctx.match.signedAt || (CLOSED as readonly string[]).includes(ctx.match.status) || ctx.match.status === "suspendido") throw conflict("partido_cerrado", "El partido ya se cerró")
      // Solo pueden aparecer jugadores que podían jugar (suspendidos, pendientes y sin asistencia mínima, no)
      const playoff = ctx.round.phase !== "regular"
      const ok = [...(await this.eligible(tx, ctx.match.homeId, { playoff, minAttendance: ctx.config.playoffs.minAttendance })), ...(await this.eligible(tx, ctx.match.awayId, { playoff, minAttendance: ctx.config.playoffs.minAttendance }))]
      const bad = input.events.filter((e) => e.playerId && !ok.find((p) => p.playerId === e.playerId)?.eligible)
      if (bad.length) throw badRequest("jugador_no_elegible", `No pueden jugar: ${[...new Set(bad.map((e) => ok.find((p) => p.playerId === e.playerId)?.name ?? "jugador desconocido"))].join(", ")}`)
      const res = await this.replaceEvents(tx, ctx, actor, input)
      await tx.update(s.matches).set({ status: "finalizado", period: "fin", periodStartedAt: null, version: ctx.match.version + 1 }).where(eq(s.matches.id, matchId))
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: "captura_rapida", after: res })
      return res
    })
  }

  async penalties(actor: AuthContext, matchId: string, input: z.infer<typeof Penalties>) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const ctx = await this.load(tx, matchId, true)
      if (ctx.match.status !== "finalizado" || ctx.match.signedAt) throw conflict("estado_invalido", "Los penales se registran al terminar, antes de firmar")
      const pens = this.pensFor(ctx, { home: ctx.match.homeGoals, away: ctx.match.awayGoals }, input.homePens, input.awayPens)
      await tx.update(s.matches).set({ homePens: pens.home, awayPens: pens.away }).where(eq(s.matches.id, matchId))
      return pens
    })
  }

  // ---------------------------------------------------------------- cierre

  /**
   * Firma de la cédula. En una sola transacción:
   * cumplen partido los suspendidos de ambos equipos, se generan las suspensiones nuevas,
   * los cargos de arbitraje y multas, y los avisos.
   */
  async sign(actor: AuthContext, matchId: string, notes?: string) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const ctx = await this.load(tx, matchId, true)
      const { match, config } = ctx
      if (match.signedAt) throw conflict("partido_cerrado", "La cédula ya está firmada")
      if (match.status !== "finalizado") throw conflict("estado_invalido", "Primero termina el partido")
      const needsPens = match.homeGoals === match.awayGoals && ctx.round.phase !== "regular" && config.playoffs.drawTiebreak !== "posicion_tabla" && config.playoffs.series === "unico"
      if (needsPens && match.homePens === null) throw conflict("faltan_penales", "Partido de liguilla empatado: registra la tanda de penales")

      await this.serveSuspensions(tx, match.seasonId, [match.homeId, match.awayId], matchId)
      const created = await this.newSanctions(tx, ctx, actor)
      await tx.update(s.matches).set({ status: "validado", signedAt: new Date(), signedBy: actor.userId, notes: notes ?? match.notes, version: match.version + 1 }).where(eq(s.matches.id, matchId))
      await this.charges(tx, ctx, created)

      const [home, away] = [await this.teamName(tx, match.homeId), await this.teamName(tx, match.awayId)]
      const result = `${home} ${match.homeGoals}-${match.awayGoals} ${away}${match.homePens !== null ? ` (penales ${match.homePens}-${match.awayPens})` : ""}`
      await this.notifications.toUsers(tx, await this.teamUsers(tx, [match.homeId, match.awayId]), { kind: "resultado", title: "Resultado final", body: result, href: `/partidos/${matchId}` })
      for (const sct of created) {
        const [p] = await tx.select({ name: s.players.name, userId: s.players.userId }).from(s.players).where(eq(s.players.id, sct.playerId))
        const staff = await tx.select({ userId: s.teamStaff.userId }).from(s.teamStaff).innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId)).where(eq(s.seasonTeams.id, sct.seasonTeamId))
        await this.notifications.toUsers(tx, [...staff.map((x) => x.userId), ...(p?.userId ? [p.userId] : [])], {
          kind: "aviso",
          title: `${p?.name} suspendido`,
          body: `${sct.reason}: ${sct.games === 1 ? "no juega el próximo partido" : `no juega ${sct.games} partidos`}.`,
          href: `/jugadores/${sct.playerId}`,
        })
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: "firmo_cedula", after: { result, sanctions: created.length } })
      return { result, sanctions: created }
    })
  }

  /** Cada suspensión activa de un equipo que jugó cuenta un partido cumplido. */
  private async serveSuspensions(tx: Tx, seasonId: string, teams: string[], matchId: string) {
    const active = await tx
      .select()
      .from(s.sanctions)
      .where(and(eq(s.sanctions.seasonId, seasonId), inArray(s.sanctions.seasonTeamId, teams), gt(s.sanctions.remaining, 0), isNull(s.sanctions.liftedAt), or(isNull(s.sanctions.originMatchId), ne(s.sanctions.originMatchId, matchId))))
    for (const x of active) await tx.update(s.sanctions).set({ remaining: x.remaining - 1 }).where(eq(s.sanctions.id, x.id))
    await syncRosterStatus(
      tx,
      seasonId,
      active.map((x) => x.playerId).filter(Boolean) as string[],
    )
  }

  /** Suspensiones nuevas por las tarjetas de este partido (domain/discipline). */
  private async newSanctions(tx: Tx, ctx: Awaited<ReturnType<MatchesService["load"]>>, actor: AuthContext) {
    const { match, config } = ctx
    const cards = await tx
      .select({ playerId: s.matchEvents.playerId, teamId: s.matchEvents.seasonTeamId, type: s.matchEvents.type })
      .from(s.matchEvents)
      .where(and(eq(s.matchEvents.matchId, match.id), isNull(s.matchEvents.voidedAt), inArray(s.matchEvents.type, ["amarilla", "roja", "azul"])))
    const players = [...new Set(cards.map((c) => c.playerId!))]
    const prior = new Map<string, number>()
    if (players.length) {
      const rows = await tx
        .select({ playerId: s.matchEvents.playerId, n: sql<number>`count(*)::int` })
        .from(s.matchEvents)
        .innerJoin(s.matches, eq(s.matches.id, s.matchEvents.matchId))
        .where(and(eq(s.matches.seasonId, match.seasonId), ne(s.matches.id, match.id), isNotNull(s.matches.signedAt), eq(s.matchEvents.type, "amarilla"), isNull(s.matchEvents.voidedAt), inArray(s.matchEvents.playerId, players)))
        .groupBy(s.matchEvents.playerId)
      for (const r of rows) prior.set(r.playerId!, r.n)
    }
    const sus = suspensionsFromMatch(
      cards.map((c) => ({ playerId: c.playerId!, teamId: c.teamId, type: c.type as "amarilla" | "roja" | "azul" })),
      prior,
      config.discipline,
    )
    const reasons = { roja: "Tarjeta roja", doble_amarilla: "Doble amarilla", amarillas: "Amarillas acumuladas" } as const
    const created = sus.length
      ? await tx
          .insert(s.sanctions)
          .values(sus.map((x) => ({ seasonId: match.seasonId, playerId: x.playerId, seasonTeamId: x.teamId, kind: x.reason, games: x.games, remaining: x.games, reason: reasons[x.reason], originMatchId: match.id, createdBy: actor.userId })))
          .returning()
      : []
    await syncRosterStatus(
      tx,
      match.seasonId,
      created.map((x) => x.playerId!),
    )
    return created as (typeof created[number] & { playerId: string })[]
  }

  /** Cargos automáticos (si el módulo de pagos está activo): arbitraje de ambos y multas por tarjeta. */
  private async charges(tx: Tx, ctx: Awaited<ReturnType<MatchesService["load"]>>, created: { id: string; seasonTeamId: string; kind: string; playerId: string }[]) {
    if (!ctx.instance.modules.pagos) return
    const { fees } = ctx.instance
    const round = ctx.round.phase === "regular" ? `jornada ${ctx.round.number}` : "liguilla"
    if (fees.arbitraje > 0) {
      await tx
        .insert(s.payments)
        .values([ctx.match.homeId, ctx.match.awayId].map((t) => ({ seasonTeamId: t, concept: "arbitraje" as const, description: `Arbitraje ${round}`, amount: fees.arbitraje, matchId: ctx.match.id })))
        .onConflictDoNothing()
    }
    for (const x of created.filter((c) => c.kind === "roja" || c.kind === "doble_amarilla")) {
      if (fees.roja <= 0) continue
      const [p] = await tx.select({ name: s.players.name }).from(s.players).where(eq(s.players.id, x.playerId))
      await tx.insert(s.payments).values({ seasonTeamId: x.seasonTeamId, concept: "multa", description: `Multa por roja (${p?.name})`, amount: fees.roja, matchId: ctx.match.id, sanctionId: x.id })
    }
    if (fees.amarilla > 0) {
      const yellows = await tx
        .select({ team: s.matchEvents.seasonTeamId, n: sql<number>`count(*)::int` })
        .from(s.matchEvents)
        .where(and(eq(s.matchEvents.matchId, ctx.match.id), eq(s.matchEvents.type, "amarilla"), isNull(s.matchEvents.voidedAt)))
        .groupBy(s.matchEvents.seasonTeamId)
      for (const y of yellows) await tx.insert(s.payments).values({ seasonTeamId: y.team, concept: "multa", description: `Multa por ${y.n} amarilla(s)`, amount: fees.amarilla * y.n, matchId: ctx.match.id })
    }
  }

  /**
   * Corrección de un resultado validado (ROADMAP 5.5): reemplaza eventos y recalcula marcador
   * y las suspensiones que nacieron de este partido. Las multas pendientes ligadas a ellas se cancelan.
   */
  async correct(actor: AuthContext, matchId: string, input: z.infer<typeof CorrectResult>) {
    return this.db.transaction(async (tx) => {
      const ctx = await this.load(tx, matchId, true)
      if (ctx.match.status !== "validado") throw conflict("estado_invalido", "Solo se corrigen resultados validados")
      const before = { home: ctx.match.homeGoals, away: ctx.match.awayGoals, pens: [ctx.match.homePens, ctx.match.awayPens] }
      const res = await this.replaceEvents(tx, ctx, actor, input)
      // Primero se cancelan las multas: al borrar la sanción, su vínculo con el pago se pierde
      const old = await tx.select().from(s.sanctions).where(eq(s.sanctions.originMatchId, matchId))
      if (old.length) {
        await tx
          .update(s.payments)
          .set({ status: "cancelado" })
          .where(and(inArray(s.payments.sanctionId, old.map((o) => o.id)), eq(s.payments.status, "pendiente")))
        await tx.delete(s.sanctions).where(eq(s.sanctions.originMatchId, matchId))
      }
      await syncRosterStatus(
        tx,
        ctx.match.seasonId,
        old.map((o) => o.playerId!).filter(Boolean),
      )
      const created = await this.newSanctions(tx, ctx, actor)
      await this.charges(tx, ctx, created)
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: "corrigio_resultado", before, after: res, reason: input.reason })
      await this.notifications.toUsers(tx, await this.teamUsers(tx, [ctx.match.homeId, ctx.match.awayId]), { kind: "resultado", title: "Resultado corregido", body: `Nuevo marcador ${res.score.home}-${res.score.away}. Motivo: ${input.reason}`, href: `/partidos/${matchId}` })
      return { ...res, sanctions: created }
    })
  }

  /** ROADMAP 5.4: no presentación. */
  async forfeit(actor: AuthContext, matchId: string, input: z.infer<typeof ForfeitInput>) {
    return this.db.transaction(async (tx) => {
      await this.assertCaptor(tx, actor, matchId)
      const ctx = await this.load(tx, matchId, true)
      const { match, config } = ctx
      const absent = this.side(match, input.absentSeasonTeamId)
      if (match.signedAt || (CLOSED as readonly string[]).includes(match.status)) throw conflict("partido_cerrado", "El partido ya se cerró")
      if ((LIVE as readonly string[]).includes(match.status)) throw conflict("estado_invalido", "El partido ya empezó")
      const present = absent === "home" ? match.awayId : match.homeId
      const [homeGoals, awayGoals] = absent === "home" ? [config.forfeit.goalsAgainst, config.forfeit.goalsFor] : [config.forfeit.goalsFor, config.forfeit.goalsAgainst]
      await tx
        .update(s.matchEvents)
        .set({ voidedAt: new Date(), voidedBy: actor.userId })
        .where(and(eq(s.matchEvents.matchId, matchId), isNull(s.matchEvents.voidedAt)))
      await tx.update(s.matches).set({ status: "forfeit", period: "fin", forfeitBy: input.absentSeasonTeamId, homeGoals, awayGoals, homePens: null, awayPens: null, signedAt: new Date(), signedBy: actor.userId, notes: input.reason, version: match.version + 1 }).where(eq(s.matches.id, matchId))
      const [st] = await tx
        .update(s.seasonTeams)
        .set({ forfeits: sql`${s.seasonTeams.forfeits} + 1` })
        .where(eq(s.seasonTeams.id, input.absentSeasonTeamId))
        .returning()
      if (config.forfeit.pointsDeduction > 0) {
        await tx.insert(s.tableAdjustments).values({ seasonId: match.seasonId, seasonTeamId: input.absentSeasonTeamId, points: -config.forfeit.pointsDeduction, reason: `No se presentó (partido ${matchId.slice(0, 8)})`, createdBy: actor.userId })
      }
      // El equipo que sí se presentó cumple partido de sus suspendidos
      await this.serveSuspensions(tx, match.seasonId, [present], matchId)
      const absentName = await this.teamName(tx, input.absentSeasonTeamId)
      if (config.forfeit.maxBeforeRemoval > 0 && st!.forfeits >= config.forfeit.maxBeforeRemoval) {
        await this.notifications.toRole(tx, "admin", { kind: "aviso", title: `${absentName}: ${st!.forfeits} no presentaciones`, body: `Llegó al límite de ${config.forfeit.maxBeforeRemoval}. Decide si se da de baja.`, href: `/equipos/${st!.teamId}` })
      }
      await this.notifications.toUsers(tx, await this.teamUsers(tx, [match.homeId, match.awayId]), { kind: "resultado", title: "No presentación", body: `${absentName} no se presentó. Marcador ${homeGoals}-${awayGoals}.`, href: `/partidos/${matchId}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: "forfeit", after: { absent: input.absentSeasonTeamId, homeGoals, awayGoals }, reason: input.reason })
      return { homeGoals, awayGoals, forfeits: st!.forfeits }
    })
  }

  async changeStatus(actor: AuthContext, matchId: string, input: z.infer<typeof MatchStatusChange>) {
    return this.db.transaction(async (tx) => {
      const { match } = await this.load(tx, matchId, true)
      if (match.signedAt || (CLOSED as readonly string[]).includes(match.status)) throw conflict("partido_cerrado", "El partido ya se cerró")
      await tx.update(s.matches).set({ status: input.status, periodStartedAt: null, notes: input.reason, version: match.version + 1 }).where(eq(s.matches.id, matchId))
      await this.notifications.toUsers(tx, await this.teamUsers(tx, [match.homeId, match.awayId]), { kind: "aviso", title: input.status === "suspendido" ? "Partido suspendido" : "Partido cancelado", body: input.reason, href: `/partidos/${matchId}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: `partido_${input.status}`, reason: input.reason })
      return { status: input.status }
    })
  }
}
