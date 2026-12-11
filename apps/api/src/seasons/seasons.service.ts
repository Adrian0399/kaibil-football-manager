import { Inject, Injectable } from "@nestjs/common"
import { and, asc, eq, inArray, ne, notInArray, sql } from "drizzle-orm"
import type { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { SeasonConfig, type CloneSeason, type Enroll, type MatchSchedulePatch, type SeasonInput, type SeasonPatch, type SeasonSchedule } from "@kaibil/contracts"
import { moveConflicts, restingTeams, roundCapacity, roundRobin, scheduleSeason, slotsPerWeek, type MatchSlot } from "@kaibil/domain"
import type { AuthContext } from "../common/auth-context"
import { AppError, badRequest, conflict, notFound, unauthorized } from "../common/errors"
import type { Executor, Tx } from "../common/db"
import { DB } from "../common/tokens"
import { AuditService } from "../audit/audit.service"
import { NotificationsService } from "../notifications/notifications.service"

type Schedule = z.infer<typeof SeasonSchedule>
const OPEN_FOR_ENROLLMENT = ["inscripciones", "calendario_borrador"] as const
/** Un partido suspendido (lluvia, cancha) se reprograma igual que uno sin jugar */
const MOVABLE = ["programado", "reprogramado", "suspendido"] as const
const ACTIVE = ["calendario_borrador", "en_curso", "liguilla"] as const

/** Fecha y hora local de la instancia → timestamptz (lo convierte PostgreSQL con la zona de la instancia). */
const localToUtc = (date: string, time: string) => sql`((${`${date} ${time}`})::timestamp at time zone (select timezone from instance_config limit 1))`
const localDate = sql<string>`to_char(${s.matches.startsAt} at time zone (select timezone from instance_config limit 1), 'YYYY-MM-DD')`
const localTime = sql<string>`to_char(${s.matches.startsAt} at time zone (select timezone from instance_config limit 1), 'HH24:MI')`

@Injectable()
export class SeasonsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- lectura

  private async load(db: Executor, id: string, lock = false) {
    const q = db.select().from(s.seasons).where(eq(s.seasons.id, id))
    const [season] = lock ? await q.for("update") : await q
    if (!season) throw notFound("esa temporada")
    const [league] = await db.select().from(s.leagues).where(eq(s.leagues.id, season.leagueId))
    return { season, league: league!, config: SeasonConfig.parse(season.config) }
  }

  async schedule(db: Executor, seasonId: string): Promise<Schedule> {
    const [season] = await db.select({ startDate: s.seasons.startDate }).from(s.seasons).where(eq(s.seasons.id, seasonId))
    const days = await db.select().from(s.seasonDays).where(eq(s.seasonDays.seasonId, seasonId)).orderBy(asc(s.seasonDays.weekday), asc(s.seasonDays.firstTime))
    const links = days.length ? await db.select().from(s.seasonDayFields).where(inArray(s.seasonDayFields.seasonDayId, days.map((d) => d.id))) : []
    const excluded = await db.select({ date: s.seasonExcludedDates.date }).from(s.seasonExcludedDates).where(eq(s.seasonExcludedDates.seasonId, seasonId)).orderBy(asc(s.seasonExcludedDates.date))
    return {
      startDate: season!.startDate,
      days: days.map((d) => ({ weekday: d.weekday, firstTime: d.firstTime.slice(0, 5), slotMinutes: d.slotMinutes, slots: d.slots, fields: links.filter((l) => l.seasonDayId === d.id).map((l) => l.fieldId) })),
      excludedDates: excluded.map((e) => e.date),
    }
  }

  /** Temporada para mostrar. Si el dueño la marcó como privada, pide sesión. */
  async get(id: string, viewer?: AuthContext) {
    const { season, league, config } = await this.load(this.db, id)
    if (!config.public && !viewer) throw unauthorized()
    const teams = await this.teams(this.db, id)
    return { ...season, config, league: { id: league.id, name: league.name, modality: league.modality, category: league.category }, schedule: await this.schedule(this.db, id), teams }
  }

  private teams(db: Executor, seasonId: string) {
    return db
      .select({ id: s.seasonTeams.id, teamId: s.teams.id, name: sql<string>`coalesce(${s.seasonTeams.displayName}, ${s.teams.name})`, short: s.teams.short, primaryColor: s.teams.primaryColor, secondaryColor: s.teams.secondaryColor, status: s.seasonTeams.status, crestFileId: s.teams.crestFileId })
      .from(s.seasonTeams)
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(eq(s.seasonTeams.seasonId, seasonId))
      .orderBy(asc(s.seasonTeams.createdAt))
  }

  /** Jornadas con sus partidos, fecha y hora local. */
  async rounds(seasonId: string, viewer?: AuthContext) {
    const { config } = await this.load(this.db, seasonId)
    if (!config.public && !viewer) throw unauthorized()
    const rounds = await this.db.select().from(s.rounds).where(eq(s.rounds.seasonId, seasonId)).orderBy(asc(s.rounds.number))
    const matches = await this.db
      .select({
        id: s.matches.id,
        roundId: s.matches.roundId,
        homeId: s.matches.homeId,
        awayId: s.matches.awayId,
        fieldId: s.matches.fieldId,
        field: s.fields.name,
        venueId: s.fields.venueId,
        date: localDate,
        time: localTime,
        status: s.matches.status,
        homeGoals: s.matches.homeGoals,
        awayGoals: s.matches.awayGoals,
        refereeId: s.matchReferees.userId,
        referee: s.users.name,
      })
      .from(s.matches)
      .leftJoin(s.fields, eq(s.fields.id, s.matches.fieldId))
      .leftJoin(s.matchReferees, and(eq(s.matchReferees.matchId, s.matches.id), eq(s.matchReferees.role, "central")))
      .leftJoin(s.users, eq(s.users.id, s.matchReferees.userId))
      .where(eq(s.matches.seasonId, seasonId))
      .orderBy(asc(s.matches.startsAt), asc(s.fields.name))
    return rounds.map((r) => ({ ...r, matches: matches.filter((m) => m.roundId === r.id) }))
  }

  // ---------------------------------------------------------------- alta y cambios

  /** Las canchas deben existir, estar activas y admitir la modalidad de la liga. */
  private async checkFields(db: Executor, modality: string, schedule: Schedule) {
    const ids = [...new Set(schedule.days.flatMap((d) => d.fields))]
    const fields = ids.length ? await db.select().from(s.fields).where(inArray(s.fields.id, ids)) : []
    for (const id of ids) {
      const f = fields.find((x) => x.id === id)
      if (!f || !f.active) throw badRequest("cancha_invalida", "Una de las canchas no existe o está inactiva", { "schedule.days": "Revisa las canchas" })
      if (!(f.modalities as string[]).includes(modality)) throw badRequest("cancha_incompatible", `${f.name} no es apta para ${modality}`, { "schedule.days": `${f.name} no admite ${modality}` })
    }
    const weekdays = schedule.days.map((d) => d.weekday)
    if (new Set(weekdays.map((w, i) => `${w}|${schedule.days[i]!.firstTime}`)).size !== weekdays.length) throw badRequest("dia_repetido", "Hay dos horarios iguales el mismo día")
  }

  private async writeSchedule(tx: Tx, seasonId: string, schedule: Schedule) {
    await tx.delete(s.seasonDays).where(eq(s.seasonDays.seasonId, seasonId))
    await tx.delete(s.seasonExcludedDates).where(eq(s.seasonExcludedDates.seasonId, seasonId))
    for (const d of schedule.days) {
      const [day] = await tx.insert(s.seasonDays).values({ seasonId, weekday: d.weekday, firstTime: d.firstTime, slotMinutes: d.slotMinutes, slots: d.slots }).returning({ id: s.seasonDays.id })
      await tx.insert(s.seasonDayFields).values(d.fields.map((fieldId) => ({ seasonDayId: day!.id, fieldId })))
    }
    if (schedule.excludedDates.length) await tx.insert(s.seasonExcludedDates).values([...new Set(schedule.excludedDates)].map((date) => ({ seasonId, date })))
    await tx.update(s.seasons).set({ startDate: schedule.startDate }).where(eq(s.seasons.id, seasonId))
  }

  async create(actor: AuthContext, input: z.infer<typeof SeasonInput>) {
    const [league] = await this.db.select().from(s.leagues).where(eq(s.leagues.id, input.leagueId))
    if (!league || !league.active) throw notFound("esa liga")
    await this.checkFields(this.db, league.modality, input.schedule)
    return this.db.transaction(async (tx) => {
      const [season] = await tx.insert(s.seasons).values({ leagueId: league.id, name: input.name, status: "inscripciones", startDate: input.schedule.startDate, config: input.config }).returning()
      await this.writeSchedule(tx, season!.id, input.schedule)
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: season!.id, action: "alta_temporada", after: { name: input.name, config: input.config, schedule: input.schedule } })
      return season!
    })
  }

  /**
   * Antes de publicar se puede cambiar todo (y el borrador del calendario se descarta).
   * Ya publicada, solo reglas que se recalculan sin tocar el calendario: puntos, desempates, disciplina, liguilla, estadísticas.
   */
  async update(actor: AuthContext, id: string, patch: z.infer<typeof SeasonPatch>) {
    return this.db.transaction(async (tx) => {
      const { season, league, config } = await this.load(tx, id, true)
      if (season.status === "cerrada") throw conflict("temporada_cerrada", "La temporada ya cerró")
      const started = season.status === "en_curso" || season.status === "liguilla"
      if (started) {
        if (patch.schedule) throw conflict("calendario_publicado", "El calendario ya se publicó: mueve partidos uno por uno")
        if (patch.config && (patch.config.slots !== config.slots || patch.config.doubleRound !== config.doubleRound)) throw conflict("calendario_publicado", "Cupos y formato no cambian con el calendario publicado")
        if (season.status === "liguilla" && patch.config && JSON.stringify(patch.config.playoffs) !== JSON.stringify(config.playoffs)) throw conflict("liguilla_en_curso", "La liguilla ya empezó")
      }
      if (patch.schedule) await this.checkFields(tx, league.modality, patch.schedule)
      const set: Partial<typeof s.seasons.$inferInsert> = {}
      if (patch.name) set.name = patch.name
      if (patch.config) set.config = patch.config
      if (Object.keys(set).length) await tx.update(s.seasons).set(set).where(eq(s.seasons.id, id))
      if (patch.schedule) await this.writeSchedule(tx, id, patch.schedule)
      if (season.status === "calendario_borrador" && (patch.schedule || (patch.config && (patch.config.slots !== config.slots || patch.config.doubleRound !== config.doubleRound)))) {
        await this.dropDraft(tx, id)
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: id, action: "edito_temporada", before: { name: season.name, config }, after: patch })
      return (await this.load(tx, id)).season
    })
  }

  private async dropDraft(tx: Tx, seasonId: string) {
    await tx.delete(s.matches).where(eq(s.matches.seasonId, seasonId))
    await tx.delete(s.rounds).where(eq(s.rounds.seasonId, seasonId))
    await tx.update(s.seasons).set({ status: "inscripciones" }).where(eq(s.seasons.id, seasonId))
  }

  /** Nueva temporada con la configuración y horarios de otra de la misma liga (ROADMAP 10.1). */
  async clone(actor: AuthContext, fromId: string, input: z.infer<typeof CloneSeason>) {
    const { season, config } = await this.load(this.db, fromId)
    const schedule = await this.schedule(this.db, fromId)
    const teams = input.teams ? (await this.teams(this.db, fromId)).filter((t) => t.status === "inscrito") : []
    return this.db.transaction(async (tx) => {
      const [next] = await tx.insert(s.seasons).values({ leagueId: season.leagueId, name: input.name, status: "inscripciones", startDate: input.startDate, config }).returning()
      await this.writeSchedule(tx, next!.id, { ...schedule, startDate: input.startDate, excludedDates: [] })
      if (teams.length) await tx.insert(s.seasonTeams).values(teams.slice(0, config.slots).map((t) => ({ seasonId: next!.id, teamId: t.teamId })))
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: next!.id, action: "clono_temporada", after: { from: fromId, teams: teams.length } })
      return next!
    })
  }

  // ---------------------------------------------------------------- inscripción

  /** Cargo de inscripción (ROADMAP 4.14) si el módulo de pagos está activo. Vence al iniciar la temporada. */
  private async inscriptionCharge(tx: Tx, seasonTeamId: string, season: { name: string; startDate: string }) {
    const [inst] = await tx.select({ modules: s.instanceConfig.modules, fees: s.instanceConfig.fees }).from(s.instanceConfig)
    if (!inst?.modules.pagos || inst.fees.inscripcion <= 0) return
    await tx.insert(s.payments).values({ seasonTeamId, concept: "inscripcion", description: `Inscripción ${season.name}`, amount: inst.fees.inscripcion, dueDate: season.startDate })
  }

  /** ROADMAP 5.6: sin pasar los cupos; los que no caben quedan en lista de espera. */
  async enroll(actor: AuthContext, seasonId: string, input: z.infer<typeof Enroll>) {
    return this.db.transaction(async (tx) => {
      const { season, config } = await this.load(tx, seasonId, true)
      if (!(OPEN_FOR_ENROLLMENT as readonly string[]).includes(season.status)) throw conflict("inscripciones_cerradas", "Las inscripciones ya cerraron")
      let teamId: string
      if ("teamId" in input) {
        const [t] = await tx.select({ id: s.teams.id }).from(s.teams).where(eq(s.teams.id, input.teamId))
        if (!t) throw notFound("ese equipo")
        teamId = t.id
      } else {
        const { crestId, ...team } = input.team
        const [t] = await tx.insert(s.teams).values({ ...team, crestFileId: crestId ?? null }).returning({ id: s.teams.id })
        teamId = t!.id
      }
      const enrolled = await tx.$count(s.seasonTeams, and(eq(s.seasonTeams.seasonId, seasonId), eq(s.seasonTeams.status, "inscrito")))
      const status = enrolled >= config.slots ? "lista_espera" : "inscrito"
      const [st] = await tx
        .insert(s.seasonTeams)
        .values({ seasonId, teamId, status })
        .returning()
      if (status === "inscrito") await this.inscriptionCharge(tx, st!.id, season)
      if (season.status === "calendario_borrador" && status === "inscrito") await this.dropDraft(tx, seasonId)
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "inscribio_equipo", after: { teamId, status } })
      return st!
    })
  }

  /** Baja antes de publicar: libera el cupo y sube al primero de la lista de espera. */
  async withdraw(actor: AuthContext, seasonId: string, seasonTeamId: string) {
    return this.db.transaction(async (tx) => {
      const { season } = await this.load(tx, seasonId, true)
      if (!(OPEN_FOR_ENROLLMENT as readonly string[]).includes(season.status)) throw conflict("calendario_publicado", "Con el calendario publicado, la baja se registra como no presentación en sus partidos")
      // El borrador tiene partidos de este equipo: se descarta antes de borrar la inscripción
      if (season.status === "calendario_borrador") await this.dropDraft(tx, seasonId)
      const [current] = await tx.select().from(s.seasonTeams).where(and(eq(s.seasonTeams.id, seasonTeamId), eq(s.seasonTeams.seasonId, seasonId)))
      if (!current) throw notFound("esa inscripción")
      // Lo no pagado se cancela; si ya pagó algo, la inscripción se conserva como baja (el reembolso es manual)
      await tx.delete(s.payments).where(and(eq(s.payments.seasonTeamId, seasonTeamId), ne(s.payments.status, "pagado")))
      const paid = await tx.$count(s.payments, eq(s.payments.seasonTeamId, seasonTeamId))
      await tx.delete(s.rosters).where(eq(s.rosters.seasonTeamId, seasonTeamId))
      const [st] = paid
        ? await tx.update(s.seasonTeams).set({ status: "baja" }).where(eq(s.seasonTeams.id, seasonTeamId)).returning()
        : await tx.delete(s.seasonTeams).where(eq(s.seasonTeams.id, seasonTeamId)).returning()
      if (!st) throw notFound("esa inscripción")
      st.status = current.status
      let promoted: string | undefined
      if (st.status === "inscrito") {
        const [next] = await tx
          .select({ id: s.seasonTeams.id })
          .from(s.seasonTeams)
          .where(and(eq(s.seasonTeams.seasonId, seasonId), eq(s.seasonTeams.status, "lista_espera")))
          .orderBy(asc(s.seasonTeams.createdAt))
          .limit(1)
        if (next) {
          await tx.update(s.seasonTeams).set({ status: "inscrito" }).where(eq(s.seasonTeams.id, next.id))
          await this.inscriptionCharge(tx, next.id, season)
          promoted = next.id
        }
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "baja_equipo", before: st, after: { promoted } })
      return { promoted: promoted ?? null }
    })
  }

  // ---------------------------------------------------------------- calendario

  /** Propuesta de calendario sin guardar: emparejamientos + horarios + capacidad. */
  async proposal(db: Executor, seasonId: string) {
    const { season, config } = await this.load(db, seasonId)
    const schedule = await this.schedule(db, seasonId)
    const teams = (await this.teams(db, seasonId)).filter((t) => t.status === "inscrito")
    if (teams.length < 2) throw conflict("pocos_equipos", "Se necesitan al menos 2 equipos inscritos")
    if (!schedule.days.length) throw conflict("sin_horarios", "Define los días, horarios y canchas de la temporada")
    const ids = teams.map((t) => t.id)
    const pairings = roundRobin(ids, { doubleRound: config.doubleRound })
    const capacity = roundCapacity(ids.length, slotsPerWeek(schedule.days))
    const fieldIds = [...new Set(schedule.days.flatMap((d) => d.fields))]
    // Horarios ya ocupados por otras temporadas en las mismas canchas (ROADMAP 12.1)
    const busy = await db
      .select({ date: localDate, time: localTime, field: sql<string>`${s.matches.fieldId}` })
      .from(s.matches)
      .where(and(inArray(s.matches.fieldId, fieldIds), ne(s.matches.seasonId, seasonId), notInArray(s.matches.status, ["cancelado", "suspendido"])))
    const blocks = await db.select({ date: s.fieldBlocks.date, field: s.fieldBlocks.fieldId }).from(s.fieldBlocks).where(inArray(s.fieldBlocks.fieldId, fieldIds))
    const result = scheduleSeason({ pairings, startDate: season.startDate, days: schedule.days, excludedDates: schedule.excludedDates, blocks, busy })
    const byes = restingTeams(ids, pairings)
    return { teams, capacity, result, byes }
  }

  async preview(seasonId: string) {
    const { teams, capacity, result, byes } = await this.proposal(this.db, seasonId)
    const name = (id: string) => teams.find((t) => t.id === id)?.name ?? id
    const rounds = [...new Set(result.matches.map((m) => m.round))].map((round) => ({
      number: round,
      bye: byes.get(round) ? name(byes.get(round)!) : null,
      matches: result.matches.filter((m) => m.round === round).map((m) => ({ home: name(m.home), away: name(m.away), date: m.date, time: m.time, fieldId: m.field })),
    }))
    return { capacity, skippedWeeks: result.skippedWeeks, unscheduledRounds: result.unscheduledRounds, rounds }
  }

  /** Genera el borrador: jornadas, partidos con hora local convertida a UTC y árbitros por rotación. */
  async generate(actor: AuthContext, seasonId: string) {
    return this.db.transaction(async (tx) => {
      const { season } = await this.load(tx, seasonId, true)
      if (!(OPEN_FOR_ENROLLMENT as readonly string[]).includes(season.status)) throw conflict("calendario_publicado", "El calendario ya se publicó")
      const { result, byes, capacity } = await this.proposal(tx, seasonId)
      if (!capacity.fits) throw new AppError(409, "sin_capacidad", `Faltan ${capacity.missing} horarios por jornada: agrega una cancha, un día u horarios.`)
      if (result.unscheduledRounds.length) throw new AppError(409, "sin_capacidad", `No caben las jornadas ${result.unscheduledRounds.join(", ")} con los horarios, festivos y bloqueos actuales.`)
      await tx.delete(s.matches).where(eq(s.matches.seasonId, seasonId))
      await tx.delete(s.rounds).where(eq(s.rounds.seasonId, seasonId))
      const roundIds = new Map<number, string>()
      for (const n of [...new Set(result.matches.map((m) => m.round))].sort((a, b) => a - b)) {
        const [r] = await tx.insert(s.rounds).values({ seasonId, number: n, phase: "regular", byeSeasonTeamId: byes.get(n) ?? null }).returning({ id: s.rounds.id })
        roundIds.set(n, r!.id)
      }
      const inserted = await tx
        .insert(s.matches)
        .values(result.matches.map((m) => ({ seasonId, roundId: roundIds.get(m.round)!, homeId: m.home, awayId: m.away, fieldId: m.field, startsAt: localToUtc(m.date, m.time) })))
        .returning({ id: s.matches.id })
      const refs = await this.assignReferees(
        tx,
        inserted.map((x, i) => ({ matchId: x.id, key: `${result.matches[i]!.date} ${result.matches[i]!.time}` })),
      )
      await tx.update(s.seasons).set({ status: "calendario_borrador" }).where(eq(s.seasons.id, seasonId))
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "genero_calendario", after: { matches: inserted.length, rounds: roundIds.size, skippedWeeks: result.skippedWeeks.length } })
      return { matches: inserted.length, rounds: roundIds.size, skippedWeeks: result.skippedWeeks, refereesAssigned: refs }
    })
  }

  /** Reparte árbitros activos: al que menos partidos lleva y que no tenga otro a la misma hora. */
  private async assignReferees(tx: Tx, items: { matchId: string; key: string }[]) {
    const refs = await tx
      .select({ id: s.users.id })
      .from(s.userRoles)
      .innerJoin(s.users, eq(s.users.id, s.userRoles.userId))
      .where(and(eq(s.userRoles.role, "arbitro"), eq(s.users.active, true)))
      .orderBy(asc(s.users.name))
    if (!refs.length) return 0
    const taken = await tx
      .select({ userId: s.matchReferees.userId, key: sql<string>`${localDate} || ' ' || ${localTime}` })
      .from(s.matchReferees)
      .innerJoin(s.matches, eq(s.matches.id, s.matchReferees.matchId))
      .where(notInArray(s.matches.status, ["cancelado", "suspendido", "validado"]))
    const busy = new Set(taken.map((t) => `${t.userId}|${t.key}`))
    const load = new Map(refs.map((r) => [r.id, 0]))
    let assigned = 0
    for (const item of items) {
      const free = refs.filter((r) => !busy.has(`${r.id}|${item.key}`)).sort((a, b) => load.get(a.id)! - load.get(b.id)!)
      const ref = free[0]
      if (!ref) continue
      await tx.insert(s.matchReferees).values({ matchId: item.matchId, userId: ref.id, role: "central" })
      busy.add(`${ref.id}|${item.key}`)
      load.set(ref.id, load.get(ref.id)! + 1)
      assigned++
    }
    return assigned
  }

  /** Publica: el calendario queda visible y avisa a DT, árbitros y administradores. */
  async publish(actor: AuthContext, seasonId: string) {
    return this.db.transaction(async (tx) => {
      const { season, league } = await this.load(tx, seasonId, true)
      if (season.status !== "calendario_borrador") throw conflict("sin_borrador", "Primero genera y revisa el calendario")
      await tx.update(s.seasons).set({ status: "en_curso" }).where(eq(s.seasons.id, seasonId))
      const staff = await tx
        .select({ userId: s.teamStaff.userId })
        .from(s.teamStaff)
        .innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId))
        .where(eq(s.seasonTeams.seasonId, seasonId))
      const referees = await tx
        .selectDistinct({ userId: s.matchReferees.userId })
        .from(s.matchReferees)
        .innerJoin(s.matches, eq(s.matches.id, s.matchReferees.matchId))
        .where(eq(s.matches.seasonId, seasonId))
      const body = `Ya puedes ver el calendario de ${league.name}, ${season.name}.`
      await this.notifications.toUsers(
        tx,
        [...staff, ...referees].map((x) => x.userId),
        { kind: "aviso", title: "Calendario publicado", body, href: `/ligas/${league.id}?tab=jornadas` },
      )
      await this.notifications.toRole(tx, "admin", { kind: "aviso", title: "Calendario publicado", body, href: `/ligas/${league.id}?tab=jornadas` })
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "publico_calendario" })
      return { status: "en_curso" as const }
    })
  }

  // ---------------------------------------------------------------- mover partidos

  /**
   * ROADMAP 4.7 y 5.2. Bloquean: cancha ocupada, cancha bloqueada, árbitro con otro partido a esa hora.
   * Avisan (no bloquean): equipo con otro partido ese día, fecha excluida, jugadores con partido en otra liga a la misma hora.
   */
  async moveMatch(actor: AuthContext, matchId: string, input: z.infer<typeof MatchSchedulePatch>) {
    const res = await this.db.transaction(async (tx) => {
      const [m] = await tx.select().from(s.matches).where(eq(s.matches.id, matchId)).for("update")
      if (!m) throw notFound("ese partido")
      const { season, league } = await this.load(tx, m.seasonId)
      if (!(ACTIVE as readonly string[]).includes(season.status)) throw conflict("temporada_inactiva", "La temporada no está en juego")
      if (!(MOVABLE as readonly string[]).includes(m.status)) throw conflict("partido_no_movible", "Solo se mueven partidos que no han empezado")
      const [field] = await tx.select().from(s.fields).where(eq(s.fields.id, input.fieldId))
      if (!field || !field.active) throw badRequest("cancha_invalida", "Esa cancha no existe o está inactiva", { fieldId: "No válida" })
      if (!(field.modalities as string[]).includes(league.modality)) throw badRequest("cancha_incompatible", `${field.name} no es apta para ${league.modality}`, { fieldId: "Modalidad" })
      const [current] = await tx.select({ userId: s.matchReferees.userId }).from(s.matchReferees).where(and(eq(s.matchReferees.matchId, matchId), eq(s.matchReferees.role, "central")))
      const refereeId = input.refereeId === undefined ? current?.userId : input.refereeId
      if (refereeId) {
        const [ok] = await tx
          .select({ id: s.users.id })
          .from(s.userRoles)
          .innerJoin(s.users, eq(s.users.id, s.userRoles.userId))
          .where(and(eq(s.userRoles.userId, refereeId), eq(s.userRoles.role, "arbitro"), eq(s.users.active, true)))
        if (!ok) throw badRequest("arbitro_invalido", "Esa persona no es árbitro activo", { refereeId: "No válido" })
      }

      // Partidos del mismo día en cualquier cancha (para cancha, árbitro y equipos)
      const sameDay = await tx
        .select({ id: s.matches.id, home: s.matches.homeId, away: s.matches.awayId, fieldId: s.matches.fieldId, venueId: s.fields.venueId, time: localTime, date: localDate, roundId: s.matches.roundId, refereeId: s.matchReferees.userId, seasonId: s.matches.seasonId })
        .from(s.matches)
        .leftJoin(s.fields, eq(s.fields.id, s.matches.fieldId))
        .leftJoin(s.matchReferees, and(eq(s.matchReferees.matchId, s.matches.id), eq(s.matchReferees.role, "central")))
        .where(and(sql`${localDate} = ${input.date}`, notInArray(s.matches.status, ["cancelado", "suspendido"]), ne(s.matches.id, matchId)))
      const blocks = await tx.select({ date: s.fieldBlocks.date, field: s.fieldBlocks.fieldId, venueId: s.fields.venueId }).from(s.fieldBlocks).innerJoin(s.fields, eq(s.fields.id, s.fieldBlocks.fieldId)).where(eq(s.fieldBlocks.date, input.date))
      const excluded = (await tx.select({ date: s.seasonExcludedDates.date }).from(s.seasonExcludedDates).where(eq(s.seasonExcludedDates.seasonId, m.seasonId))).map((e) => e.date)
      const slot = (x: { id: string; home: string; away: string; fieldId: string | null; venueId: string | null; time: string; date: string; refereeId: string | null }): MatchSlot => ({
        id: x.id,
        round: 0,
        home: x.home,
        away: x.away,
        date: x.date,
        time: x.time,
        field: x.fieldId ?? "",
        venueId: x.venueId ?? "",
        refereeId: x.refereeId ?? undefined,
      })
      const me: MatchSlot = { id: m.id, round: 0, home: m.homeId, away: m.awayId, date: input.date, time: input.time, field: field.id, venueId: field.venueId, refereeId: refereeId ?? undefined }
      const conflicts = moveConflicts(me, sameDay.map(slot), { blocks: blocks.map((b) => ({ date: b.date, field: b.field, venueId: b.venueId })), excludedDates: excluded })
      const blocking = conflicts.filter((c) => c.kind === "cancha_ocupada" || c.kind === "cancha_bloqueada" || c.kind === "arbitro_ocupado")
      if (blocking.length) {
        const labels = { cancha_ocupada: "La cancha ya tiene un partido a esa hora", cancha_bloqueada: "La cancha está bloqueada ese día", arbitro_ocupado: "El árbitro tiene otro partido a esa hora" } as const
        throw new AppError(409, "conflicto_calendario", blocking.map((c) => labels[c.kind as keyof typeof labels]).join(". "))
      }
      const warnings: string[] = conflicts.filter((c) => c.kind === "equipo_mismo_dia").length ? ["Uno de los equipos ya juega ese día"] : []
      if (conflicts.some((c) => c.kind === "fecha_excluida")) warnings.push("Esa fecha está marcada como excluida en la temporada")
      // ROADMAP 12.4: jugadores con partido en otra liga a la misma hora
      const atSameTime = sameDay.filter((x) => x.time === input.time && x.seasonId !== m.seasonId)
      if (atSameTime.length) {
        const mine = await tx.select({ playerId: s.rosters.playerId }).from(s.rosters).where(and(inArray(s.rosters.seasonTeamId, [m.homeId, m.awayId]), sql`${s.rosters.leftAt} is null`))
        const theirs = await tx
          .select({ playerId: s.rosters.playerId, name: s.players.name })
          .from(s.rosters)
          .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
          .where(and(inArray(s.rosters.seasonTeamId, atSameTime.flatMap((x) => [x.home, x.away])), sql`${s.rosters.leftAt} is null`))
        const shared = theirs.filter((t) => mine.some((x) => x.playerId === t.playerId))
        if (shared.length) warnings.push(`${shared.map((x) => x.name).join(", ")} juega(n) a la misma hora en otra liga`)
      }

      const published = season.status !== "calendario_borrador"
      // Partido sin fecha (p. ej. de liguilla): se programa por primera vez, no se reprograma
      const firstTime = m.startsAt === null
      if (published && !firstTime && !input.reason) throw badRequest("falta_motivo", "Escribe el motivo del cambio: llega en el aviso a los equipos", { reason: "Obligatorio" })
      const [before] = await tx.select({ date: localDate, time: localTime, fieldId: s.matches.fieldId }).from(s.matches).where(eq(s.matches.id, matchId))
      await tx
        .update(s.matches)
        .set({ startsAt: localToUtc(input.date, input.time), fieldId: field.id, status: published && !firstTime ? "reprogramado" : m.status, version: m.version + 1 })
        .where(eq(s.matches.id, matchId))
      if (refereeId !== current?.userId) {
        await tx.delete(s.matchReferees).where(and(eq(s.matchReferees.matchId, matchId), eq(s.matchReferees.role, "central")))
        if (refereeId) await tx.insert(s.matchReferees).values({ matchId, userId: refereeId, role: "central" })
      }
      if (published) {
        const staff = await tx
          .select({ userId: s.teamStaff.userId })
          .from(s.teamStaff)
          .innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId))
          .where(inArray(s.seasonTeams.id, [m.homeId, m.awayId]))
        const players = await tx
          .select({ userId: s.players.userId })
          .from(s.rosters)
          .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
          .where(and(inArray(s.rosters.seasonTeamId, [m.homeId, m.awayId]), sql`${s.rosters.leftAt} is null`, sql`${s.players.userId} is not null`))
        const ids = [...staff.map((x) => x.userId), ...players.map((x) => x.userId!), ...(refereeId ? [refereeId] : []), ...(current?.userId && current.userId !== refereeId ? [current.userId] : [])]
        await this.notifications.toUsers(
          tx,
          ids,
          firstTime
            ? { kind: "aviso", title: "Partido programado", body: `${field.name}, ${input.date} a las ${input.time}.`, href: `/partidos/${matchId}` }
            : { kind: "aviso", title: "Cambio de horario", body: `${field.name}, ${input.date} a las ${input.time}. Motivo: ${input.reason}`, href: `/partidos/${matchId}` },
        )
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "match", entityId: matchId, action: firstTime ? "programo_partido" : published ? "reprogramo_partido" : "movio_partido_borrador", before: { ...before, refereeId: current?.userId ?? null }, after: { ...input, refereeId }, reason: input.reason })
      return { warnings }
    })
    return res
  }
}
