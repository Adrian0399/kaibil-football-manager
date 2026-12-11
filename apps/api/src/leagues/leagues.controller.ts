import { Body, Controller, Get, Inject, Injectable, Param, Patch, Post } from "@nestjs/common"
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { LeagueInput, LeaguePatch, TeamInput } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { badRequest, notFound } from "../common/errors"
import { DB } from "../common/tokens"
import { parse } from "../common/validate"
import { AuditService } from "../audit/audit.service"
import { FilesService } from "../files/files.controller"

const Id = z.uuid()

@Injectable()
export class LeaguesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /** Ligas con su temporada abierta (si hay). */
  async list(includeInactive: boolean) {
    const leagues = await this.db
      .select()
      .from(s.leagues)
      .where(includeInactive ? undefined : eq(s.leagues.active, true))
      .orderBy(asc(s.leagues.name))
    const ids = leagues.map((l) => l.id)
    const seasons = ids.length
      ? await this.db
          .select({ id: s.seasons.id, leagueId: s.seasons.leagueId, name: s.seasons.name, status: s.seasons.status, startDate: s.seasons.startDate })
          .from(s.seasons)
          .where(and(inArray(s.seasons.leagueId, ids), ne(s.seasons.status, "cerrada")))
      : []
    // Última temporada cerrada de cada liga: para historial (pagos, disciplina) y el campeón vigente
    const closed = ids.length
      ? await this.db
          .select({ id: s.seasons.id, leagueId: s.seasons.leagueId, name: s.seasons.name, status: s.seasons.status, startDate: s.seasons.startDate, endDate: s.seasons.endDate })
          .from(s.seasons)
          .where(and(inArray(s.seasons.leagueId, ids), eq(s.seasons.status, "cerrada")))
          .orderBy(desc(s.seasons.startDate))
      : []
    return leagues.map((l) => ({
      ...l,
      logoUrl: l.logoFileId ? `/files/${l.logoFileId}` : null,
      currentSeason: seasons.find((x) => x.leagueId === l.id) ?? null,
      lastClosedSeason: closed.find((x) => x.leagueId === l.id) ?? null,
    }))
  }

  async get(id: string, includeInactive: boolean) {
    const l = (await this.list(includeInactive)).find((x) => x.id === id)
    if (!l) throw notFound("esa liga")
    const history = await this.db
      .select({ id: s.seasons.id, name: s.seasons.name, status: s.seasons.status, startDate: s.seasons.startDate, championId: s.seasons.championId })
      .from(s.seasons)
      .where(eq(s.seasons.leagueId, id))
      .orderBy(asc(s.seasons.startDate))
    return { ...l, seasons: history }
  }

  private async check(input: z.infer<typeof LeaguePatch>, selfId?: string) {
    if (input.logoId) await this.files.assertFile(input.logoId, ["logo", "escudo"])
    if (input.venueId) {
      const [v] = await this.db.select({ id: s.venues.id }).from(s.venues).where(eq(s.venues.id, input.venueId))
      if (!v) throw badRequest("sede_invalida", "Esa sede no existe", { venueId: "No existe" })
    }
    if (input.relegatesTo) {
      if (input.relegatesTo === selfId) throw badRequest("descenso_invalido", "Una liga no desciende a sí misma", { relegatesTo: "Elige otra liga" })
      const [l] = await this.db.select({ id: s.leagues.id }).from(s.leagues).where(eq(s.leagues.id, input.relegatesTo))
      if (!l) throw badRequest("descenso_invalido", "Esa liga no existe", { relegatesTo: "No existe" })
    }
  }

  async create(actor: AuthContext, input: z.infer<typeof LeagueInput>) {
    await this.check(input)
    const { logoId, ...rest } = input
    return this.db.transaction(async (tx) => {
      const [l] = await tx
        .insert(s.leagues)
        .values({ ...rest, logoFileId: logoId ?? null })
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "league", entityId: l!.id, action: "alta_liga", after: l })
      return l!
    })
  }

  async update(actor: AuthContext, id: string, input: z.infer<typeof LeaguePatch>) {
    await this.check(input, id)
    const { logoId, ...rest } = input
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(s.leagues).where(eq(s.leagues.id, id)).for("update")
      if (!before) throw notFound("esa liga")
      // La modalidad no cambia con una temporada en curso: las canchas y alineaciones dependen de ella
      if (input.modality && input.modality !== before.modality) {
        const [open] = await tx
          .select({ id: s.seasons.id })
          .from(s.seasons)
          .where(and(eq(s.seasons.leagueId, id), inArray(s.seasons.status, ["calendario_borrador", "en_curso", "liguilla"])))
        if (open) throw badRequest("modalidad_bloqueada", "No se puede cambiar la modalidad con una temporada en juego")
      }
      const [after] = await tx
        .update(s.leagues)
        .set({ ...rest, ...(logoId !== undefined ? { logoFileId: logoId } : {}) })
        .where(eq(s.leagues.id, id))
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "league", entityId: id, action: "edito_liga", before, after })
      return after!
    })
  }

  // ---------------------------------------------------------------- equipos (datos básicos; plantel en el módulo 4)

  async createTeam(actor: AuthContext, input: z.infer<typeof TeamInput>) {
    if (input.crestId) await this.files.assertFile(input.crestId, "escudo")
    const { crestId, ...rest } = input
    return this.db.transaction(async (tx) => {
      const [t] = await tx
        .insert(s.teams)
        .values({ ...rest, crestFileId: crestId ?? null })
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "team", entityId: t!.id, action: "alta_equipo", after: t })
      return t!
    })
  }

  listTeams() {
    return this.db.select().from(s.teams).orderBy(asc(s.teams.name))
  }
}

@Controller()
export class LeaguesController {
  constructor(@Inject(LeaguesService) private readonly leagues: LeaguesService) {}

  @Public()
  @Get("leagues")
  list(@OptionalAuth() a?: AuthContext) {
    return this.leagues.list(a?.role === "admin")
  }

  @Public()
  @Get("leagues/:id")
  get(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.leagues.get(parse(Id, id), a?.role === "admin")
  }

  @Roles("admin")
  @Post("leagues")
  create(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.leagues.create(a, parse(LeagueInput, body))
  }

  @Roles("admin")
  @Patch("leagues/:id")
  update(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.leagues.update(a, parse(Id, id), parse(LeaguePatch, body))
  }

  @Roles("admin")
  @Post("teams")
  createTeam(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.leagues.createTeam(a, parse(TeamInput, body))
  }

  @Roles("admin")
  @Get("teams")
  listTeams() {
    return this.leagues.listTeams()
  }
}
