import { Inject, Injectable } from "@nestjs/common"
import { localToday } from "../common/local-date"
import { and, asc, desc, eq, gt, inArray, isNull, max, sql } from "drizzle-orm"
import type { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { SeasonConfig, type AdjustmentInput, type Phase, type SanctionInput, type StandingsQuery } from "@kaibil/contracts"
import { computeStandings, nextRoundPairs, playoffSeeds, resolveSeries, type MatchResult } from "@kaibil/domain"
import type { AuthContext } from "../common/auth-context"
import { badRequest, conflict, notFound, unauthorized } from "../common/errors"
import type { Executor, Tx } from "../common/db"
import { DB } from "../common/tokens"
import { AuditService } from "../audit/audit.service"
import { NotificationsService } from "../notifications/notifications.service"
import { syncRosterStatus } from "./roster-status"

const CLOSED = ["validado", "forfeit"] as const
const LIVE = ["en_vivo", "medio_tiempo", "finalizado"] as const
const PHASE_BY_SIZE: Record<number, Phase> = { 16: "octavos", 8: "cuartos", 4: "semi", 2: "final" }
const NEXT: Partial<Record<Phase, Phase>> = { octavos: "cuartos", cuartos: "semi", semi: "final" }
/** Fecha y hora en la zona de la instancia, igual que en /matches y /seasons/:id/rounds */
const localDate = sql<string | null>`to_char(${s.matches.startsAt} at time zone (select timezone from instance_config limit 1), 'YYYY-MM-DD')`
const localTime = sql<string | null>`to_char(${s.matches.startsAt} at time zone (select timezone from instance_config limit 1), 'HH24:MI')`
const PHASE_NAME: Record<Phase, string> = { regular: "Fase regular", octavos: "Octavos de final", cuartos: "Cuartos de final", semi: "Semifinales", tercer_lugar: "Tercer lugar", final: "Final" }
/** Puntos de fair play por tarjeta (menos es mejor) */
const FAIRPLAY = { amarilla: 1, azul: 1, roja: 3 } as const

type Ctx = Awaited<ReturnType<CompetitionService["load"]>>

@Injectable()
export class CompetitionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async load(db: Executor, seasonId: string, lock = false) {
    const q = db.select().from(s.seasons).where(eq(s.seasons.id, seasonId))
    const [season] = lock ? await q.for("update") : await q
    if (!season) throw notFound("esa temporada")
    const teams = await db
      .select({ id: s.seasonTeams.id, teamId: s.teams.id, name: sql<string>`coalesce(${s.seasonTeams.displayName}, ${s.teams.name})`, short: s.teams.short, primaryColor: s.teams.primaryColor, secondaryColor: s.teams.secondaryColor, crestFileId: s.teams.crestFileId })
      .from(s.seasonTeams)
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(and(eq(s.seasonTeams.seasonId, seasonId), eq(s.seasonTeams.status, "inscrito")))
    return { season, config: SeasonConfig.parse(season.config), teams }
  }

  private assertVisible(ctx: Ctx, viewer?: AuthContext) {
    if (!ctx.config.public && !viewer) throw unauthorized()
  }

  // ---------------------------------------------------------------- tabla

  /** ROADMAP 4.9: tabla general, jornada a jornada y en vivo, con zonas y criterios visibles. */
  async standings(seasonId: string, q: z.infer<typeof StandingsQuery>, viewer?: AuthContext, db: Executor = this.db) {
    const ctx = await this.load(db, seasonId)
    this.assertVisible(ctx, viewer)
    const statuses = q.live === "true" ? [...CLOSED, ...LIVE] : [...CLOSED]
    const matches = await db
      .select({ round: s.rounds.number, home: s.matches.homeId, away: s.matches.awayId, homeGoals: s.matches.homeGoals, awayGoals: s.matches.awayGoals, homePens: s.matches.homePens, awayPens: s.matches.awayPens, id: s.matches.id })
      .from(s.matches)
      .innerJoin(s.rounds, eq(s.rounds.id, s.matches.roundId))
      .where(and(eq(s.matches.seasonId, seasonId), eq(s.rounds.phase, "regular"), inArray(s.matches.status, statuses as never)))
    const results: MatchResult[] = matches.map((m) => ({ ...m, homePens: m.homePens ?? undefined, awayPens: m.awayPens ?? undefined }))
    const adjustments = await db
      .select({ team: s.tableAdjustments.seasonTeamId, points: sql<number>`sum(${s.tableAdjustments.points})::int` })
      .from(s.tableAdjustments)
      .where(eq(s.tableAdjustments.seasonId, seasonId))
      .groupBy(s.tableAdjustments.seasonTeamId)
    const played = new Set(matches.map((m) => m.round))
    const byes = (await db.select({ round: s.rounds.number, teamId: s.rounds.byeSeasonTeamId }).from(s.rounds).where(eq(s.rounds.seasonId, seasonId))).filter((r) => r.teamId && played.has(r.round)) as { round: number; teamId: string }[]
    const cards = matches.length
      ? await db
          .select({ team: s.matchEvents.seasonTeamId, type: s.matchEvents.type, n: sql<number>`count(*)::int` })
          .from(s.matchEvents)
          .where(and(inArray(s.matchEvents.matchId, matches.map((m) => m.id)), isNull(s.matchEvents.voidedAt), inArray(s.matchEvents.type, ["amarilla", "roja", "azul"])))
          .groupBy(s.matchEvents.seasonTeamId, s.matchEvents.type)
      : []
    const fairPlay: Record<string, number> = {}
    for (const c of cards) fairPlay[c.team] = (fairPlay[c.team] ?? 0) + FAIRPLAY[c.type as keyof typeof FAIRPLAY] * c.n
    const rows = computeStandings(
      ctx.teams.map((t) => t.id),
      results,
      ctx.config.points,
      q.round ?? Number.POSITIVE_INFINITY,
      { tiebreakers: ctx.config.tiebreakers, adjustments: Object.fromEntries(adjustments.map((a) => [a.team, a.points])), fairPlay, byes },
    )
    const n = rows.length
    const team = (id: string) => ctx.teams.find((t) => t.id === id)!
    return {
      seasonId,
      round: q.round ?? null,
      lastRound: played.size ? Math.max(...played) : 0,
      tiebreakers: ["pts", ...ctx.config.tiebreakers],
      rows: rows.map((r, i) => ({
        ...r,
        position: i + 1,
        team: team(r.teamId),
        adjustment: adjustments.find((a) => a.team === r.teamId)?.points ?? 0,
        fairPlay: fairPlay[r.teamId] ?? 0,
        zone: i < ctx.config.playoffs.qualified ? "liguilla" : i >= n - ctx.config.promotion.relegated ? "descenso" : null,
      })),
    }
  }

  // ---------------------------------------------------------------- estadísticas

  /** Goleo, asistencias, tarjetas, jugador del partido y fair play por equipo. */
  async stats(seasonId: string, viewer?: AuthContext) {
    const ctx = await this.load(this.db, seasonId)
    this.assertVisible(ctx, viewer)
    const base = and(eq(s.matches.seasonId, seasonId), inArray(s.matches.status, [...CLOSED] as never), isNull(s.matchEvents.voidedAt))
    const byPlayer = await this.db
      .select({ playerId: s.matchEvents.playerId, name: s.players.name, photoFileId: s.players.photoFileId, team: s.matchEvents.seasonTeamId, type: s.matchEvents.type, n: sql<number>`count(*)::int` })
      .from(s.matchEvents)
      .innerJoin(s.matches, eq(s.matches.id, s.matchEvents.matchId))
      .innerJoin(s.players, eq(s.players.id, s.matchEvents.playerId))
      .where(base)
      .groupBy(s.matchEvents.playerId, s.players.name, s.players.photoFileId, s.matchEvents.seasonTeamId, s.matchEvents.type)
    const assists = ctx.config.stats.assists
      ? await this.db
          .select({ playerId: s.matchEvents.relatedPlayerId, name: s.players.name, team: s.matchEvents.seasonTeamId, n: sql<number>`count(*)::int` })
          .from(s.matchEvents)
          .innerJoin(s.matches, eq(s.matches.id, s.matchEvents.matchId))
          .innerJoin(s.players, eq(s.players.id, s.matchEvents.relatedPlayerId))
          .where(and(base, eq(s.matchEvents.type, "gol")))
          .groupBy(s.matchEvents.relatedPlayerId, s.players.name, s.matchEvents.seasonTeamId)
          .orderBy(desc(sql`count(*)`))
      : []
    const team = (id: string) => ctx.teams.find((t) => t.id === id)
    const rank = (types: string[]) => {
      const m = new Map<string, { playerId: string; name: string; photoUrl: string | null; team: ReturnType<typeof team>; value: number }>()
      for (const r of byPlayer.filter((x) => types.includes(x.type))) {
        const k = `${r.playerId}|${r.team}`
        const cur = m.get(k) ?? { playerId: r.playerId!, name: r.name, photoUrl: r.photoFileId ? `/files/${r.photoFileId}` : null, team: team(r.team), value: 0 }
        cur.value += r.n
        m.set(k, cur)
      }
      return [...m.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    }
    const fairPlay = ctx.teams
      .map((t) => {
        const own = byPlayer.filter((x) => x.team === t.id)
        const count = (type: string) => own.filter((x) => x.type === type).reduce((n, x) => n + x.n, 0)
        const [y, r, b] = [count("amarilla"), count("roja"), count("azul")]
        return { team: t, yellow: y, red: r, blue: b, points: y * FAIRPLAY.amarilla + r * FAIRPLAY.roja + b * FAIRPLAY.azul }
      })
      .sort((a, b) => a.points - b.points)
    return {
      scorers: rank(["gol", "penal"]),
      assists: assists.map((a) => ({ playerId: a.playerId, name: a.name, team: team(a.team), value: a.n })),
      yellow: rank(["amarilla"]),
      red: rank(["roja"]),
      mvp: ctx.config.stats.mvp ? rank(["mvp"]) : [],
      fairPlay,
    }
  }

  // ---------------------------------------------------------------- liguilla

  private async regularPending(db: Executor, seasonId: string) {
    return db.$count(
      s.matches,
      and(eq(s.matches.seasonId, seasonId), sql`${s.matches.roundId} in (select id from ${s.rounds} where season_id = ${seasonId} and phase = 'regular')`, sql`${s.matches.status} not in ('validado', 'forfeit', 'cancelado')`),
    )
  }

  private async nextRoundNumber(tx: Tx, seasonId: string) {
    const [r] = await tx.select({ n: max(s.rounds.number) }).from(s.rounds).where(eq(s.rounds.seasonId, seasonId))
    return (r?.n ?? 0) + 1
  }

  /** Crea una ronda de liguilla: series y su primer partido (sin fecha: el admin la programa). */
  private async createPhase(tx: Tx, seasonId: string, phase: Phase, pairs: [string, string][]) {
    const [round] = await tx.insert(s.rounds).values({ seasonId, number: await this.nextRoundNumber(tx, seasonId), phase }).returning()
    for (const [slot, [better, worse]] of pairs.entries()) {
      const [series] = await tx.insert(s.playoffSeries).values({ seasonId, phase, slot, betterId: better, worseId: worse }).returning()
      await tx.insert(s.matches).values({ seasonId, roundId: round!.id, seriesId: series!.id, seriesGame: 1, homeId: better, awayId: worse })
    }
    return round!
  }

  /** Genera la liguilla al terminar la fase regular (ROADMAP 4.10): cruces 1vN, 2vN-1… */
  async createPlayoffs(actor: AuthContext, seasonId: string) {
    return this.db.transaction(async (tx) => {
      const ctx = await this.load(tx, seasonId, true)
      const q = ctx.config.playoffs.qualified
      if (ctx.season.status !== "en_curso") throw conflict("estado_invalido", ctx.season.status === "liguilla" ? "La liguilla ya se generó" : "La temporada no está en curso")
      if (q < 2) throw conflict("sin_liguilla", "Esta temporada no tiene liguilla: el campeón es el primero de la tabla")
      const pending = await this.regularPending(tx, seasonId)
      if (pending) throw conflict("fase_regular_abierta", `Faltan ${pending} partidos de fase regular por cerrar`)
      const table = await this.standings(seasonId, {}, actor, tx)
      if (table.rows.length < q) throw conflict("pocos_equipos", `Clasifican ${q} pero solo hay ${table.rows.length} equipos`)
      const pairs = playoffSeeds(table.rows, q).map(([a, b]) => [a.teamId, b.teamId] as [string, string])
      const phase = PHASE_BY_SIZE[q]!
      await this.createPhase(tx, seasonId, phase, pairs)
      await tx.update(s.seasons).set({ status: "liguilla" }).where(eq(s.seasons.id, seasonId))
      await this.notifications.toRole(tx, "admin", { kind: "aviso", title: "Liguilla generada", body: `${PHASE_NAME[phase]}: programa fecha y cancha de cada partido.`, href: `/ligas/${ctx.season.leagueId}?tab=liguilla` })
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "genero_liguilla", after: { phase, pairs } })
      return this.bracket(seasonId, actor, tx)
    })
  }

  /** Cuadro con cada serie, sus partidos y su estado según la configuración (único o mejor de 3). */
  async bracket(seasonId: string, viewer?: AuthContext, db: Executor = this.db) {
    const ctx = await this.load(db, seasonId)
    this.assertVisible(ctx, viewer)
    const series = await db.select().from(s.playoffSeries).where(eq(s.playoffSeries.seasonId, seasonId)).orderBy(asc(s.playoffSeries.slot))
    const games = series.length
      ? await db
          .select({ id: s.matches.id, seriesId: s.matches.seriesId, game: s.matches.seriesGame, homeId: s.matches.homeId, awayId: s.matches.awayId, homeGoals: s.matches.homeGoals, awayGoals: s.matches.awayGoals, homePens: s.matches.homePens, awayPens: s.matches.awayPens, status: s.matches.status, startsAt: s.matches.startsAt, date: localDate, time: localTime, field: s.fields.name })
          .from(s.matches)
          .leftJoin(s.fields, eq(s.fields.id, s.matches.fieldId))
          .where(inArray(s.matches.seriesId, series.map((x) => x.id)))
          .orderBy(asc(s.matches.seriesGame))
      : []
    const team = (id: string | null) => (id ? (ctx.teams.find((t) => t.id === id) ?? null) : null)
    const phases: Phase[] = ["octavos", "cuartos", "semi", "tercer_lugar", "final"]
    return {
      config: ctx.config.playoffs,
      champion: team(ctx.season.championId),
      runnerUp: team(ctx.season.runnerUpId),
      third: team(ctx.season.thirdId),
      phases: phases
        .filter((p) => series.some((x) => x.phase === p))
        .map((p) => ({
          phase: p,
          name: PHASE_NAME[p],
          series: series
            .filter((x) => x.phase === p)
            .map((x) => {
              const g = games.filter((m) => m.seriesId === x.id)
              const state = resolveSeries(
                g.filter((m) => (CLOSED as readonly string[]).includes(m.status)).map((m) => ({ ...m, homePens: m.homePens ?? undefined, awayPens: m.awayPens ?? undefined })),
                x.betterId,
                x.worseId,
                ctx.config.playoffs,
              )
              return { id: x.id, slot: x.slot, better: team(x.betterId), worse: team(x.worseId), winner: team(x.winnerId ?? state.winner ?? null), wins: state.wins, needsAnotherGame: state.needsAnotherGame, games: g }
            }),
        })),
    }
  }

  /**
   * Avanza la liguilla: crea el siguiente partido de las series que lo necesitan (mejor de 3),
   * y cuando toda la ronda está decidida, la siguiente ronda (y el tercer lugar si aplica) o el campeón.
   */
  async advance(actor: AuthContext, seasonId: string) {
    return this.db.transaction(async (tx) => {
      const ctx = await this.load(tx, seasonId, true)
      if (ctx.season.status !== "liguilla") throw conflict("estado_invalido", "La temporada no está en liguilla")
      const b = await this.bracket(seasonId, actor, tx)
      const open = b.phases.filter((p) => p.series.some((x) => !x.winner))
      let created = 0
      for (const p of open) {
        for (const x of p.series.filter((y) => !y.winner)) {
          const unplayed = x.games.some((g) => !(CLOSED as readonly string[]).includes(g.status) && g.status !== "cancelado")
          if (!x.needsAnotherGame || unplayed) continue
          const game = x.games.length + 1
          // Juego 2 de local el peor sembrado; juegos 1 y 3, el mejor
          const [home, away] = game % 2 === 0 ? [x.worse!.id, x.better!.id] : [x.better!.id, x.worse!.id]
          const [round] = await tx.select({ id: s.matches.roundId }).from(s.matches).where(eq(s.matches.seriesId, x.id)).limit(1)
          await tx.insert(s.matches).values({ seasonId, roundId: round!.id, seriesId: x.id, seriesGame: game, homeId: home, awayId: away })
          created++
        }
      }
      if (open.length) {
        // Las series decididas guardan su ganador
        for (const p of b.phases) for (const x of p.series) if (x.winner) await tx.update(s.playoffSeries).set({ winnerId: x.winner.id }).where(eq(s.playoffSeries.id, x.id))
        return { done: false, createdGames: created, message: created ? `Se crearon ${created} partidos de serie por programar` : "Aún hay series sin decidir" }
      }
      for (const p of b.phases) for (const x of p.series) await tx.update(s.playoffSeries).set({ winnerId: x.winner!.id }).where(eq(s.playoffSeries.id, x.id))

      const last = b.phases.filter((p) => p.phase !== "tercer_lugar").at(-1)!
      if (last.phase === "final") {
        const final = last.series[0]!
        const runnerUp = final.winner!.id === final.better!.id ? final.worse! : final.better!
        let third: string | null = null
        const thirdPlace = b.phases.find((p) => p.phase === "tercer_lugar")?.series[0]
        if (thirdPlace) third = thirdPlace.winner!.id
        else {
          // Sin partido por el tercer lugar: el perdedor de semifinal mejor ubicado en la tabla
          const semi = b.phases.find((p) => p.phase === "semi")
          const table = await this.standings(seasonId, {}, actor, tx)
          const pos = (id: string) => table.rows.findIndex((r) => r.teamId === id)
          const losers = (semi?.series ?? []).map((x) => (x.winner!.id === x.better!.id ? x.worse!.id : x.better!.id)).sort((a, c) => pos(a) - pos(c))
          third = losers[0] ?? null
        }
        await tx.update(s.seasons).set({ championId: final.winner!.id, runnerUpId: runnerUp.id, thirdId: third }).where(eq(s.seasons.id, seasonId))
        await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "campeon", after: { champion: final.winner!.name, runnerUp: runnerUp.name } })
        return { done: true, champion: final.winner, runnerUp, third: ctx.teams.find((t) => t.id === third) ?? null }
      }
      const table = await this.standings(seasonId, {}, actor, tx)
      const seed = (id: string) => table.rows.findIndex((r) => r.teamId === id) + 1
      const winners = last.series.map((x) => x.winner!.id)
      const next = NEXT[last.phase]!
      await this.createPhase(tx, seasonId, next, nextRoundPairs(winners, seed))
      if (next === "final" && ctx.config.playoffs.thirdPlace) {
        const losers = last.series.map((x) => (x.winner!.id === x.better!.id ? x.worse!.id : x.better!.id))
        await this.createPhase(tx, seasonId, "tercer_lugar", nextRoundPairs(losers, seed))
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "avanzo_liguilla", after: { phase: next } })
      return { done: false, phase: next, message: `${PHASE_NAME[next]} generada: programa fecha y cancha` }
    })
  }

  /**
   * Cierra la temporada (ROADMAP 4.10): campeón por liguilla o, sin liguilla, el primero de la tabla.
   * Los últimos lugares quedan marcados para descender a la liga configurada.
   */
  async close(actor: AuthContext, seasonId: string) {
    return this.db.transaction(async (tx) => {
      const ctx = await this.load(tx, seasonId, true)
      if (ctx.season.status === "cerrada") throw conflict("temporada_cerrada", "La temporada ya cerró")
      const pending = await this.regularPending(tx, seasonId)
      if (pending) throw conflict("fase_regular_abierta", `Faltan ${pending} partidos de fase regular por cerrar`)
      const table = await this.standings(seasonId, {}, actor, tx)
      let { championId, runnerUpId, thirdId } = ctx.season
      if (ctx.config.playoffs.qualified >= 2) {
        if (!championId) throw conflict("liguilla_abierta", "La liguilla aún no tiene campeón")
      } else {
        ;[championId, runnerUpId, thirdId] = [table.rows[0]?.teamId ?? null, table.rows[1]?.teamId ?? null, table.rows[2]?.teamId ?? null]
      }
      const relegated = ctx.config.promotion.relegated ? table.rows.slice(-ctx.config.promotion.relegated).map((r) => r.team) : []
      const [league] = await tx.select().from(s.leagues).where(eq(s.leagues.id, ctx.season.leagueId))
      const [target] = league!.relegatesTo ? await tx.select({ id: s.leagues.id, name: s.leagues.name }).from(s.leagues).where(eq(s.leagues.id, league!.relegatesTo)) : []
      await tx.update(s.seasons).set({ status: "cerrada", championId, runnerUpId, thirdId, endDate: await localToday(tx) }).where(eq(s.seasons.id, seasonId))
      await tx.insert(s.standingsSnapshots).values({ seasonId, round: 0, rows: table.rows }).onConflictDoUpdate({ target: [s.standingsSnapshots.seasonId, s.standingsSnapshots.round], set: { rows: table.rows } })
      const champion = ctx.teams.find((t) => t.id === championId)
      const staff = await tx.select({ userId: s.teamStaff.userId }).from(s.teamStaff).where(inArray(s.teamStaff.teamId, ctx.teams.map((t) => t.teamId)))
      await this.notifications.toUsers(tx, staff.map((x) => x.userId), { kind: "resultado", title: `¡${champion?.name} campeón!`, body: `${league!.name}, ${ctx.season.name}.`, href: `/ligas/${league!.id}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "cerro_temporada", after: { champion: champion?.name, relegated: relegated.map((r) => r.name) } })
      return { champion, runnerUp: ctx.teams.find((t) => t.id === runnerUpId) ?? null, third: ctx.teams.find((t) => t.id === thirdId) ?? null, relegated, relegatesTo: target ?? null }
    })
  }

  /** Salón de la fama de una liga. */
  async champions(leagueId: string) {
    return this.db
      .select({ seasonId: s.seasons.id, season: s.seasons.name, endDate: s.seasons.endDate, champion: s.teams.name, short: s.teams.short, primaryColor: s.teams.primaryColor, secondaryColor: s.teams.secondaryColor })
      .from(s.seasons)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.seasons.championId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(and(eq(s.seasons.leagueId, leagueId), eq(s.seasons.status, "cerrada")))
      .orderBy(desc(s.seasons.startDate))
  }

  // ---------------------------------------------------------------- disciplina y ajustes

  async sanctions(seasonId: string, active?: boolean) {
    return this.db
      .select({ id: s.sanctions.id, playerId: s.sanctions.playerId, player: s.players.name, seasonTeamId: s.sanctions.seasonTeamId, team: s.teams.name, kind: s.sanctions.kind, games: s.sanctions.games, remaining: s.sanctions.remaining, reason: s.sanctions.reason, originMatchId: s.sanctions.originMatchId, liftedAt: s.sanctions.liftedAt, createdAt: s.sanctions.createdAt })
      .from(s.sanctions)
      .leftJoin(s.players, eq(s.players.id, s.sanctions.playerId))
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.sanctions.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(and(eq(s.sanctions.seasonId, seasonId), active === undefined ? undefined : active ? and(gt(s.sanctions.remaining, 0), isNull(s.sanctions.liftedAt)) : sql`(${s.sanctions.remaining} = 0 or ${s.sanctions.liftedAt} is not null)`))
      .orderBy(desc(s.sanctions.createdAt))
  }

  /** ROADMAP 4.11: sanción manual (partidos de castigo). */
  async addSanction(actor: AuthContext, input: z.infer<typeof SanctionInput>) {
    return this.db.transaction(async (tx) => {
      const [r] = await tx
        .select({ seasonTeamId: s.rosters.seasonTeamId, name: s.players.name, userId: s.players.userId })
        .from(s.rosters)
        .innerJoin(s.players, eq(s.players.id, s.rosters.playerId))
        .where(and(eq(s.rosters.playerId, input.playerId), eq(s.rosters.seasonId, input.seasonId), isNull(s.rosters.leftAt)))
      if (!r) throw badRequest("jugador_invalido", "El jugador no está en un equipo de esta temporada")
      const [x] = await tx.insert(s.sanctions).values({ seasonId: input.seasonId, playerId: input.playerId, seasonTeamId: r.seasonTeamId, kind: "manual", games: input.games, remaining: input.games, reason: input.reason, createdBy: actor.userId }).returning()
      await syncRosterStatus(tx, input.seasonId, [input.playerId])
      const staff = await tx.select({ userId: s.teamStaff.userId }).from(s.teamStaff).innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId)).where(eq(s.seasonTeams.id, r.seasonTeamId))
      await this.notifications.toUsers(tx, [...staff.map((y) => y.userId), ...(r.userId ? [r.userId] : [])], { kind: "aviso", title: `${r.name} suspendido`, body: `${input.reason}. ${input.games} ${input.games === 1 ? "partido" : "partidos"}.`, href: `/jugadores/${input.playerId}` })
      await this.audit.log(tx, { userId: actor.userId, entity: "sanction", entityId: x!.id, action: "sanciono", after: x, reason: input.reason })
      return x!
    })
  }

  async liftSanction(actor: AuthContext, id: string, reason: string) {
    return this.db.transaction(async (tx) => {
      const [x] = await tx.select().from(s.sanctions).where(eq(s.sanctions.id, id)).for("update")
      if (!x) throw notFound("esa sanción")
      if (x.liftedAt || x.remaining === 0) throw conflict("sancion_inactiva", "La sanción ya no está activa")
      await tx.update(s.sanctions).set({ liftedAt: new Date(), liftedBy: actor.userId }).where(eq(s.sanctions.id, id))
      if (x.playerId) await syncRosterStatus(tx, x.seasonId, [x.playerId])
      await this.audit.log(tx, { userId: actor.userId, entity: "sanction", entityId: id, action: "levanto_sancion", before: x, reason })
    })
  }

  async adjustments(seasonId: string) {
    return this.db
      .select({ id: s.tableAdjustments.id, seasonTeamId: s.tableAdjustments.seasonTeamId, team: s.teams.name, points: s.tableAdjustments.points, reason: s.tableAdjustments.reason, createdAt: s.tableAdjustments.createdAt })
      .from(s.tableAdjustments)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.tableAdjustments.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
      .where(eq(s.tableAdjustments.seasonId, seasonId))
      .orderBy(desc(s.tableAdjustments.createdAt))
  }

  /** ROADMAP 4.9: ajuste manual con motivo, visible para todos. */
  async addAdjustment(actor: AuthContext, seasonId: string, input: z.infer<typeof AdjustmentInput>) {
    return this.db.transaction(async (tx) => {
      const ctx = await this.load(tx, seasonId)
      if (!ctx.teams.some((t) => t.id === input.seasonTeamId)) throw badRequest("equipo_invalido", "Ese equipo no está inscrito en la temporada")
      if (ctx.season.status === "cerrada") throw conflict("temporada_cerrada", "La temporada ya cerró")
      const [a] = await tx.insert(s.tableAdjustments).values({ seasonId, ...input, createdBy: actor.userId }).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: seasonId, action: "ajuste_tabla", after: a, reason: input.reason })
      return a!
    })
  }

  async removeAdjustment(actor: AuthContext, id: string) {
    await this.db.transaction(async (tx) => {
      const [a] = await tx.delete(s.tableAdjustments).where(eq(s.tableAdjustments.id, id)).returning()
      if (!a) throw notFound("ese ajuste")
      await this.audit.log(tx, { userId: actor.userId, entity: "season", entityId: a.seasonId, action: "quito_ajuste", before: a })
    })
  }
}
