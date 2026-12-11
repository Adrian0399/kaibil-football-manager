import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Param, Patch, Post, Put, Query } from "@nestjs/common"
import { localToday } from "../common/local-date"
import { and, asc, eq, ilike, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { AddToRoster, AssignStaff, PlayerPatch, RosterPatch, SeasonConfig, TeamPatch, Transfer } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { badRequest, conflict, forbidden, notFound } from "../common/errors"
import type { Executor } from "../common/db"
import { DB } from "../common/tokens"
import { parse } from "../common/validate"
import { AuditService } from "../audit/audit.service"
import { FilesService } from "../files/files.controller"
import { NotificationsService } from "../notifications/notifications.service"

const Id = z.uuid()

/** Edad cumplida en una fecha (para validar la categoría). */
export function ageOn(birth: string, on: string) {
  const [by, bm, bd] = birth.split("-").map(Number) as [number, number, number]
  const [y, m, d] = on.split("-").map(Number) as [number, number, number]
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

@Injectable()
export class TeamsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- permisos

  /** Admin, o DT/delegado del equipo. */
  async assertManages(db: Executor, actor: AuthContext, teamId: string) {
    if (actor.role === "admin") return
    if (actor.role !== "dt" && actor.role !== "delegado") throw forbidden()
    const [own] = await db
      .select()
      .from(s.teamStaff)
      .where(and(eq(s.teamStaff.teamId, teamId), eq(s.teamStaff.userId, actor.userId)))
    if (!own) throw forbidden("Solo el cuerpo técnico del equipo puede hacer esto")
  }

  /** Inscripción con su temporada y reglas. */
  private async seasonTeam(db: Executor, seasonTeamId: string) {
    const [row] = await db
      .select({ st: s.seasonTeams, season: s.seasons, team: s.teams })
      .from(s.seasonTeams)
      .innerJoin(s.seasons, eq(s.seasons.id, s.seasonTeams.seasonId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(eq(s.seasonTeams.id, seasonTeamId))
    if (!row) throw notFound("ese equipo en la temporada")
    return { ...row, config: SeasonConfig.parse(row.season.config) }
  }

  private async assertWindow(db: Executor, season: { status: string }, config: z.infer<typeof SeasonConfig>) {
    if (season.status === "cerrada") throw conflict("temporada_cerrada", "La temporada ya cerró")
    if (config.roster.changesUntil && (await localToday(db)) > config.roster.changesUntil) throw conflict("fuera_de_plazo", `El plazo para altas y bajas terminó el ${config.roster.changesUntil}`)
  }

  private assertAge(birthDate: string | null, season: { startDate: string }, config: z.infer<typeof SeasonConfig>) {
    const { minAge, maxAge } = config.roster
    if ((minAge === undefined && maxAge === undefined) || !birthDate) return
    const age = ageOn(birthDate, season.startDate)
    if ((minAge !== undefined && age < minAge) || (maxAge !== undefined && age > maxAge)) {
      throw conflict("fuera_de_categoria", `El jugador tiene ${age} años y la categoría es de ${minAge ?? "cualquier edad"} a ${maxAge ?? "cualquier edad"}`)
    }
  }

  // ---------------------------------------------------------------- equipo

  async get(teamId: string, viewer?: AuthContext) {
    const [team] = await this.db.select().from(s.teams).where(eq(s.teams.id, teamId))
    if (!team) throw notFound("ese equipo")
    const staff = await this.db
      .select({ userId: s.users.id, name: s.users.name, role: s.teamStaff.role })
      .from(s.teamStaff)
      .innerJoin(s.users, eq(s.users.id, s.teamStaff.userId))
      .where(eq(s.teamStaff.teamId, teamId))
    const seasons = await this.db
      .select({ id: s.seasonTeams.id, seasonId: s.seasons.id, season: s.seasons.name, status: s.seasonTeams.status, seasonStatus: s.seasons.status, leagueId: s.leagues.id, league: s.leagues.name, modality: s.leagues.modality })
      .from(s.seasonTeams)
      .innerJoin(s.seasons, eq(s.seasons.id, s.seasonTeams.seasonId))
      .innerJoin(s.leagues, eq(s.leagues.id, s.seasons.leagueId))
      .where(eq(s.seasonTeams.teamId, teamId))
      .orderBy(asc(s.seasons.startDate))
    const current = seasons.find((x) => x.seasonStatus !== "cerrada" && x.status === "inscrito")
    const canManage = viewer ? await this.assertManages(this.db, viewer, teamId).then(() => true, () => false) : false
    return {
      ...team,
      crestUrl: team.crestFileId ? `/files/${team.crestFileId}` : null,
      staff,
      seasons,
      roster: current ? await this.roster(current.id, canManage) : [],
      canManage,
    }
  }

  async update(actor: AuthContext, teamId: string, input: z.infer<typeof TeamPatch>) {
    await this.assertManages(this.db, actor, teamId)
    if (input.crestId) await this.files.assertFile(input.crestId, "escudo")
    const { crestId, ...rest } = input
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(s.teams).where(eq(s.teams.id, teamId)).for("update")
      if (!before) throw notFound("ese equipo")
      const [after] = await tx
        .update(s.teams)
        .set({ ...rest, ...(crestId !== undefined ? { crestFileId: crestId } : {}) })
        .where(eq(s.teams.id, teamId))
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "team", entityId: teamId, action: "edito_equipo", before, after })
      return after!
    })
  }

  /** Asignar DT o delegado a una persona con cuenta. Un solo DT por equipo (lo garantiza la base). */
  async assignStaff(actor: AuthContext, teamId: string, input: z.infer<typeof AssignStaff>) {
    return this.db.transaction(async (tx) => {
      const [u] = await tx.select({ id: s.users.id, active: s.users.active, name: s.users.name }).from(s.users).where(eq(s.users.id, input.userId))
      if (!u?.active) throw badRequest("usuario_invalido", "Esa cuenta no existe o está desactivada")
      const [team] = await tx.select({ name: s.teams.name }).from(s.teams).where(eq(s.teams.id, teamId))
      if (!team) throw notFound("ese equipo")
      if (input.role === "dt") await tx.delete(s.teamStaff).where(and(eq(s.teamStaff.teamId, teamId), eq(s.teamStaff.role, "dt")))
      await tx.insert(s.teamStaff).values({ teamId, userId: input.userId, role: input.role }).onConflictDoUpdate({ target: [s.teamStaff.teamId, s.teamStaff.userId], set: { role: input.role } })
      await this.notifications.toUsers(tx, [input.userId], { kind: "aviso", title: "Nuevo equipo", body: `Ahora eres ${input.role === "dt" ? "director técnico" : "delegado"} de ${team.name}.`, href: `/equipos/${teamId}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "team", entityId: teamId, action: "asigno_staff", after: input })
    })
  }

  async removeStaff(actor: AuthContext, teamId: string, userId: string) {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(s.teamStaff)
        .where(and(eq(s.teamStaff.teamId, teamId), eq(s.teamStaff.userId, userId)))
        .returning()
      if (!row) throw notFound("esa persona en el equipo")
      // Las sesiones abiertas como DT o delegado de este equipo dejan de servir
      await tx
        .update(s.sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(s.sessions.userId, userId), isNull(s.sessions.revokedAt), inArray(s.sessions.activeRole, ["dt", "delegado"])))
      await this.audit.log(tx, { userId: actor.userId, entity: "team", entityId: teamId, action: "quito_staff", before: row })
    })
  }

  // ---------------------------------------------------------------- plantel

  /** Plantel vigente. La fecha de nacimiento y la asistencia solo las ve el cuerpo técnico o el admin. */
  async roster(seasonTeamId: string, full: boolean) {
    const rows = await this.db
      .select({
        id: s.rosters.id,
        playerId: s.players.id,
        name: s.players.name,
        nickname: s.players.nickname,
        number: s.rosters.number,
        position: sql<string | null>`coalesce(${s.rosters.position}, ${s.players.position})`,
        status: s.rosters.status,
        captain: s.rosters.captain,
        photoFileId: s.players.photoFileId,
        hasAccount: sql<boolean>`${s.players.userId} is not null`,
        birthDate: s.players.birthDate,
        attended: sql<number>`(select count(*)::int from ${s.lineups} l join ${s.matches} m on m.id = l.match_id join ${s.rounds} r on r.id = m.round_id where l.player_id = ${s.players}.id and l.season_team_id = ${s.rosters}.season_team_id and l.checked_in and r.phase = 'regular')`,
      })
      .from(s.rosters)
      .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
      .where(and(eq(s.rosters.seasonTeamId, seasonTeamId), isNull(s.rosters.leftAt)))
      .orderBy(asc(s.rosters.number))
    return rows.map(({ birthDate, attended, photoFileId, ...r }) => ({ ...r, photoUrl: photoFileId ? `/files/${photoFileId}` : null, ...(full ? { birthDate, attended } : {}) }))
  }

  async rosterFor(seasonTeamId: string, viewer?: AuthContext) {
    const { st } = await this.seasonTeam(this.db, seasonTeamId)
    const full = viewer ? await this.assertManages(this.db, viewer, st.teamId).then(() => true, () => false) : false
    return this.roster(seasonTeamId, full)
  }

  /** ROADMAP 5.1: si ya está en otro equipo de la misma temporada, se dice cuál. */
  private async assertFree(tx: Executor, playerId: string, seasonId: string) {
    const [other] = await tx
      .select({ team: s.teams.name, player: s.players.name })
      .from(s.rosters)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.rosters.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
      .where(and(eq(s.rosters.playerId, playerId), eq(s.rosters.seasonId, seasonId), isNull(s.rosters.leftAt)))
    if (other) throw conflict("jugador_en_otro_equipo", `${other.player} ya está inscrito en ${other.team} en esta liga.`)
  }

  private async assertRoom(tx: Executor, seasonTeamId: string, config: z.infer<typeof SeasonConfig>) {
    const n = await tx.$count(s.rosters, and(eq(s.rosters.seasonTeamId, seasonTeamId), isNull(s.rosters.leftAt)))
    if (n >= config.roster.maxPlayers) throw conflict("plantel_lleno", `El plantel ya tiene el máximo de ${config.roster.maxPlayers} jugadores`)
  }

  /** Alta de un jugador que ya tiene cuenta (p. ej. juega en otra liga del mismo dueño). Queda activo si ya fue validado antes. */
  async add(actor: AuthContext, seasonTeamId: string, input: z.infer<typeof AddToRoster>) {
    return this.db.transaction(async (tx) => {
      const { st, season, config, team } = await this.seasonTeam(tx, seasonTeamId)
      await this.assertManages(tx, actor, st.teamId)
      await this.assertWindow(tx, season, config)
      const [player] = await tx.select().from(s.players).where(eq(s.players.id, input.playerId))
      if (!player?.userId) throw badRequest("jugador_invalido", "Solo se agregan jugadores con cuenta; a los nuevos invítalos")
      this.assertAge(player.birthDate, season, config)
      await this.assertFree(tx, player.id, season.id)
      await this.assertRoom(tx, seasonTeamId, config)
      // Validado alguna vez (foto e identificación revisadas) → entra activo
      const [validated] = await tx.select({ id: s.rosters.id }).from(s.rosters).where(and(eq(s.rosters.playerId, player.id), isNotNull(s.rosters.validatedAt))).limit(1)
      const [row] = await tx
        .insert(s.rosters)
        .values({ seasonTeamId, seasonId: season.id, playerId: player.id, number: input.number, position: input.position ?? null, status: validated ? "activo" : "pendiente", ...(validated ? { validatedAt: new Date(), validatedBy: actor.userId } : {}) })
        .returning()
      await this.notifications.toUsers(tx, [player.userId], { kind: "aviso", title: "Nuevo equipo", body: `Te inscribieron en ${team.name} con el ${input.number}.`, href: `/equipos/${team.id}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "roster", entityId: row!.id, action: "alta_jugador", after: row })
      return row!
    })
  }

  async patch(actor: AuthContext, rosterId: string, input: z.infer<typeof RosterPatch>) {
    return this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(s.rosters).where(eq(s.rosters.id, rosterId)).for("update")
      if (!r || r.leftAt) throw notFound("ese jugador en el plantel")
      const { st } = await this.seasonTeam(tx, r.seasonTeamId)
      await this.assertManages(tx, actor, st.teamId)
      if (input.status && (r.status === "pendiente" || r.status === "suspendido")) throw conflict("estado_bloqueado", r.status === "pendiente" ? "Primero el administrador valida su registro" : "Está suspendido: lo libera disciplina")
      if (input.captain) await tx.update(s.rosters).set({ captain: false }).where(and(eq(s.rosters.seasonTeamId, r.seasonTeamId), ne(s.rosters.id, rosterId)))
      const [after] = await tx.update(s.rosters).set(input).where(eq(s.rosters.id, rosterId)).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "roster", entityId: rosterId, action: "edito_jugador", before: r, after })
      return after!
    })
  }

  /** Baja: la fila se conserva para el historial. */
  async remove(actor: AuthContext, rosterId: string) {
    await this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(s.rosters).where(eq(s.rosters.id, rosterId)).for("update")
      if (!r || r.leftAt) throw notFound("ese jugador en el plantel")
      const { st, season, config } = await this.seasonTeam(tx, r.seasonTeamId)
      await this.assertManages(tx, actor, st.teamId)
      // Quien nunca jugó (pendiente) se puede quitar fuera de plazo
      if (r.status !== "pendiente") await this.assertWindow(tx, season, config)
      await tx.update(s.rosters).set({ leftAt: new Date(), status: "baja", captain: false }).where(eq(s.rosters.id, rosterId))
      await this.audit.log(tx, { userId: actor.userId, entity: "roster", entityId: rosterId, action: "baja_jugador", before: r })
    })
  }

  /** El admin valida foto, identificación y edad antes del primer partido (decisión 5). */
  async validate(actor: AuthContext, rosterId: string) {
    return this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(s.rosters).where(eq(s.rosters.id, rosterId)).for("update")
      if (!r || r.leftAt) throw notFound("ese jugador en el plantel")
      if (r.status !== "pendiente") throw conflict("ya_validado", "Ese jugador ya está validado")
      const [player] = await tx.select().from(s.players).where(eq(s.players.id, r.playerId))
      if (!player?.userId) throw conflict("sin_cuenta", "El jugador aún no crea su cuenta")
      if (!player.photoFileId) throw conflict("sin_foto", "Falta la foto del jugador")
      const { season, config } = await this.seasonTeam(tx, r.seasonTeamId)
      this.assertAge(player.birthDate, season, config)
      const [after] = await tx.update(s.rosters).set({ status: "activo", validatedAt: new Date(), validatedBy: actor.userId }).where(eq(s.rosters.id, rosterId)).returning()
      await this.notifications.toUsers(tx, [player.userId], { kind: "aviso", title: "Registro validado", body: "Ya puedes jugar. Revisa tu credencial en la app.", href: `/jugadores/${player.id}?tab=credencial` })
      await this.audit.log(tx, { userId: actor.userId, entity: "roster", entityId: rosterId, action: "valido_jugador" })
      return after!
    })
  }

  /** Pendientes de validar en todas las temporadas abiertas. */
  pending() {
    return this.db
      .select({ rosterId: s.rosters.id, playerId: s.players.id, name: s.players.name, number: s.rosters.number, birthDate: s.players.birthDate, photoFileId: s.players.photoFileId, idDocumentFileId: s.players.idDocumentFileId, hasAccount: sql<boolean>`${s.players.userId} is not null`, team: s.teams.name, seasonTeamId: s.seasonTeams.id })
      .from(s.rosters)
      .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.rosters.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .innerJoin(s.seasons, eq(s.seasons.id, s.rosters.seasonId))
      .where(and(eq(s.rosters.status, "pendiente"), isNull(s.rosters.leftAt), ne(s.seasons.status, "cerrada")))
      .orderBy(asc(s.rosters.joinedAt))
  }

  /** ROADMAP 5.1: transferencia dentro de la misma liga, solo el admin y dentro del plazo. */
  async transfer(actor: AuthContext, rosterId: string, input: z.infer<typeof Transfer>) {
    return this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(s.rosters).where(eq(s.rosters.id, rosterId)).for("update")
      if (!r || r.leftAt) throw notFound("ese jugador en el plantel")
      const to = await this.seasonTeam(tx, input.toSeasonTeamId)
      if (to.season.id !== r.seasonId) throw badRequest("otra_temporada", "La transferencia es entre equipos de la misma temporada")
      if (to.st.id === r.seasonTeamId) throw badRequest("mismo_equipo", "Ya está en ese equipo")
      await this.assertWindow(tx, to.season, to.config)
      if (r.status === "suspendido") throw conflict("suspendido", "Un jugador suspendido no se transfiere hasta cumplir su sanción")
      await this.assertRoom(tx, to.st.id, to.config)
      await tx.update(s.rosters).set({ leftAt: new Date(), status: "baja", captain: false }).where(eq(s.rosters.id, rosterId))
      const [row] = await tx
        .insert(s.rosters)
        .values({ seasonTeamId: to.st.id, seasonId: r.seasonId, playerId: r.playerId, number: input.number, position: r.position, status: r.status === "pendiente" ? "pendiente" : "activo", validatedAt: r.validatedAt, validatedBy: r.validatedBy })
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "roster", entityId: row!.id, action: "transfirio_jugador", before: { seasonTeamId: r.seasonTeamId }, after: { seasonTeamId: to.st.id }, reason: input.reason })
      return row!
    })
  }

  // ---------------------------------------------------------------- jugadores

  /** Búsqueda para agregar al plantel: solo con cuenta. */
  /** Busca jugadores con cuenta. Con `seasonId`, solo los inscritos (vigentes) en esa temporada. */
  search(q: string, seasonId?: string) {
    const inSeason = seasonId ? sql`exists (select 1 from ${s.rosters} r where r.player_id = ${s.players.id} and r.season_id = ${seasonId} and r.left_at is null)` : undefined
    return this.db
      .select({ id: s.players.id, name: s.players.name, position: s.players.position, photoFileId: s.players.photoFileId, teams: sql<string[]>`coalesce((select array_agg(t.name) from ${s.rosters} r join ${s.seasonTeams} st on st.id = r.season_team_id join ${s.teams} t on t.id = st.team_id where r.player_id = ${s.players}.id and r.left_at is null), '{}')` })
      .from(s.players)
      .where(and(isNotNull(s.players.userId), ilike(s.players.name, `%${q}%`), inSeason))
      .orderBy(asc(s.players.name))
      .limit(20)
  }

  async player(id: string, viewer?: AuthContext) {
    const [p] = await this.db.select().from(s.players).where(eq(s.players.id, id))
    if (!p) throw notFound("ese jugador")
    const teams = await this.db
      .select({ seasonTeamId: s.seasonTeams.id, teamId: s.teams.id, team: s.teams.name, short: s.teams.short, primaryColor: s.teams.primaryColor, secondaryColor: s.teams.secondaryColor, league: s.leagues.name, season: s.seasons.name, number: s.rosters.number, status: s.rosters.status })
      .from(s.rosters)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.rosters.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .innerJoin(s.seasons, eq(s.seasons.id, s.rosters.seasonId))
      .innerJoin(s.leagues, eq(s.leagues.id, s.seasons.leagueId))
      .where(and(eq(s.rosters.playerId, id), isNull(s.rosters.leftAt)))
    // Números por equipo vigente: partidos (pasó lista o tuvo eventos), goles, asistencias, tarjetas y últimos 5 resultados
    const stats = await Promise.all(
      teams.map(async (t) => {
        const [row] = (await this.db.execute(sql`
          with played as (
            select m.id, m.home_id, m.away_id, m.home_goals, m.away_goals, m.starts_at from ${s.matches} m
            where m.status in ('validado', 'forfeit') and ${t.seasonTeamId} in (m.home_id, m.away_id)
              and (exists (select 1 from ${s.lineups} l where l.match_id = m.id and l.player_id = ${id} and l.checked_in)
                or exists (select 1 from ${s.matchEvents} e where e.match_id = m.id and e.player_id = ${id} and e.voided_at is null))
          )
          select
            (select count(*)::int from played) as pj,
            (select count(*)::int from ${s.matchEvents} e join played on played.id = e.match_id where e.player_id = ${id} and e.type in ('gol', 'penal') and e.voided_at is null) as goals,
            (select count(*)::int from ${s.matchEvents} e join played on played.id = e.match_id where e.related_player_id = ${id} and e.type = 'gol' and e.voided_at is null) as assists,
            (select count(*)::int from ${s.matchEvents} e join played on played.id = e.match_id where e.player_id = ${id} and e.type = 'amarilla' and e.voided_at is null) as yellow,
            (select count(*)::int from ${s.matchEvents} e join played on played.id = e.match_id where e.player_id = ${id} and e.type = 'roja' and e.voided_at is null) as red,
            (select count(*)::int from ${s.matchEvents} e join played on played.id = e.match_id where e.player_id = ${id} and e.type = 'mvp' and e.voided_at is null) as mvp,
            (select coalesce(json_agg(x order by x.starts_at desc), '[]') from (
              select p.starts_at, p.home_id = ${t.seasonTeamId} as home, p.home_goals, p.away_goals,
                (select coalesce(st.display_name, tm.name) from ${s.seasonTeams} st join ${s.teams} tm on tm.id = st.team_id where st.id = case when p.home_id = ${t.seasonTeamId} then p.away_id else p.home_id end) as rival,
                (select count(*)::int from ${s.matchEvents} e where e.match_id = p.id and e.player_id = ${id} and e.type in ('gol', 'penal') and e.voided_at is null) as goals
              from played p order by p.starts_at desc limit 5) x) as last
        `)) as unknown as { pj: number; goals: number; assists: number; yellow: number; red: number; mvp: number; last: { home: boolean; home_goals: number; away_goals: number; rival: string; goals: number }[] }[]
        const last = (row?.last ?? []).map((x) => {
          const [gf, gc] = x.home ? [x.home_goals, x.away_goals] : [x.away_goals, x.home_goals]
          return { rival: x.rival, score: `${gf}-${gc}`, result: (gf > gc ? "G" : gf < gc ? "P" : "E") as "G" | "E" | "P", goals: x.goals }
        })
        return { seasonTeamId: t.seasonTeamId, pj: row?.pj ?? 0, goals: row?.goals ?? 0, assists: row?.assists ?? 0, yellow: row?.yellow ?? 0, red: row?.red ?? 0, mvp: row?.mvp ?? 0, last }
      }),
    )
    const self = viewer?.userId && viewer.userId === p.userId
    const priv = self || viewer?.role === "admin"
    return {
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      position: p.position,
      foot: p.foot,
      photoUrl: p.photoFileId ? `/files/${p.photoFileId}` : null,
      teams,
      stats,
      ...(priv ? { birthDate: p.birthDate, idDocumentUrl: p.idDocumentFileId ? `/files/${p.idDocumentFileId}` : null } : {}),
      isMe: !!self,
    }
  }

  /** El propio jugador o el admin. Cambiar la foto de un jugador ya validado no cambia su estado. */
  async patchPlayer(actor: AuthContext, id: string, input: z.infer<typeof PlayerPatch>) {
    return this.db.transaction(async (tx) => {
      const [p] = await tx.select().from(s.players).where(eq(s.players.id, id)).for("update")
      if (!p) throw notFound("ese jugador")
      if (actor.role !== "admin" && p.userId !== actor.userId) throw forbidden()
      if (input.photoId) await this.files.assertFile(input.photoId, "foto_jugador")
      if (input.idDocumentId) await this.files.assertFile(input.idDocumentId, "identificacion")
      const { photoId, idDocumentId, ...rest } = input
      const [after] = await tx
        .update(s.players)
        .set({ ...rest, ...(photoId ? { photoFileId: photoId } : {}), ...(idDocumentId !== undefined ? { idDocumentFileId: idDocumentId } : {}) })
        .where(eq(s.players.id, id))
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "player", entityId: id, action: "edito_ficha", before: p, after })
      return after!
    })
  }
}

@Controller()
export class TeamsController {
  constructor(@Inject(TeamsService) private readonly teams: TeamsService) {}

  @Public()
  @Get("teams/:id")
  get(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.teams.get(parse(Id, id), a)
  }

  @Roles("admin", "dt", "delegado")
  @Patch("teams/:id")
  update(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.update(a, parse(Id, id), parse(TeamPatch, body))
  }

  @Roles("admin")
  @Put("teams/:id/staff")
  @HttpCode(204)
  assignStaff(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.assignStaff(a, parse(Id, id), parse(AssignStaff, body))
  }

  @Roles("admin")
  @Delete("teams/:id/staff/:userId")
  @HttpCode(204)
  removeStaff(@Auth() a: AuthContext, @Param("id") id: string, @Param("userId") userId: string) {
    return this.teams.removeStaff(a, parse(Id, id), parse(Id, userId))
  }

  @Public()
  @Get("season-teams/:id/roster")
  roster(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.teams.rosterFor(parse(Id, id), a)
  }

  @Roles("admin", "dt", "delegado")
  @Post("season-teams/:id/roster")
  add(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.add(a, parse(Id, id), parse(AddToRoster, body))
  }

  @Roles("admin", "dt", "delegado")
  @Patch("rosters/:id")
  patch(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.patch(a, parse(Id, id), parse(RosterPatch, body))
  }

  @Roles("admin", "dt", "delegado")
  @Delete("rosters/:id")
  @HttpCode(204)
  remove(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.teams.remove(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("rosters/:id/validate")
  @HttpCode(200)
  validate(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.teams.validate(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("rosters/:id/transfer")
  transfer(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.transfer(a, parse(Id, id), parse(Transfer, body))
  }

  @Roles("admin")
  @Get("rosters/pending")
  pending() {
    return this.teams.pending()
  }

  @Roles("admin", "dt", "delegado")
  @Get("players")
  search(@Query("q") q: string, @Query("seasonId") seasonId?: string) {
    return this.teams.search(parse(z.string().trim().min(2).max(60), q), seasonId === undefined ? undefined : parse(Id, seasonId))
  }

  @Public()
  @Get("players/:id")
  player(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.teams.player(parse(Id, id), a)
  }

  @Patch("players/:id")
  patchPlayer(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.teams.patchPlayer(a, parse(Id, id), parse(PlayerPatch, body))
  }
}

