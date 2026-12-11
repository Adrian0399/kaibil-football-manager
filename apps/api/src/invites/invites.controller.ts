import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Param, Post, Req, Res } from "@nestjs/common"
import { localToday } from "../common/local-date"
import type { FastifyReply, FastifyRequest } from "fastify"
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm"
import { randomInt } from "node:crypto"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { AcceptInvite, CreateInvite, SeasonConfig } from "@kaibil/contracts"
import { Auth, Public, Roles, type AuthContext } from "../common/auth-context"
import { AppError, badRequest, conflict, forbidden, notFound } from "../common/errors"
import { DB, ENV, MESSENGER } from "../common/tokens"
import { parse } from "../common/validate"
import type { Env } from "../env"
import { AuditService } from "../audit/audit.service"
import { meta, setSessionCookies } from "../auth/auth.controller"
import { AuthService, type Meta } from "../auth/auth.service"
import { hashPassword } from "../auth/crypto"
import type { Messenger } from "../auth/messenger"
import { NotificationsService } from "../notifications/notifications.service"
import { FilesService } from "../files/files.controller"

const INVITE_DAYS = 14
const ROLE_LABEL = { admin: "administrador", arbitro: "árbitro", asistente: "capturista", dt: "director técnico", delegado: "delegado", jugador: "jugador", soporte: "soporte" } as const

@Injectable()
export class InvitesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /**
   * Invitar. El administrador invita a cualquier rol; el DT solo a jugadores de su equipo (decisión 5).
   * Para jugadores se crea la ficha y el alta "pendiente" en la temporada abierta del equipo.
   */
  async create(actor: AuthContext, input: z.infer<typeof CreateInvite>) {
    if (actor.role !== "admin") {
      if (actor.role !== "dt" || input.role !== "jugador") throw forbidden("Solo puedes invitar jugadores a tu equipo")
      const [own] = await this.db
        .select()
        .from(s.teamStaff)
        .where(and(eq(s.teamStaff.userId, actor.userId), eq(s.teamStaff.teamId, input.teamId!), eq(s.teamStaff.role, "dt")))
      if (!own) throw forbidden("Solo puedes invitar jugadores a tu equipo")
    }

    // Si la persona ya tiene cuenta no se invita: se agrega desde el buscador del plantel
    const contact = input.contact
    const [existing] = await this.db
      .select({ id: s.users.id })
      .from(s.users)
      .where(or(eq(sql`lower(${s.users.email})`, contact.toLowerCase()), eq(s.users.phone, contact)))
      .limit(1)
    if (existing) throw conflict("ya_tiene_cuenta", "Esa persona ya tiene cuenta. Agrégala desde el buscador.")

    return this.db.transaction(async (tx) => {
      let prefix = "KF"
      let teamName: string | undefined
      if (input.teamId) {
        const [team] = await tx.select().from(s.teams).where(eq(s.teams.id, input.teamId))
        if (!team) throw notFound("ese equipo")
        prefix = team.short
        teamName = team.name
        if (input.role === "dt") {
          const [dt] = await tx.select().from(s.teamStaff).where(and(eq(s.teamStaff.teamId, team.id), eq(s.teamStaff.role, "dt")))
          if (dt) throw conflict("equipo_con_dt", "El equipo ya tiene director técnico")
        }
      } else {
        const [c] = await tx.select({ short: s.instanceConfig.short }).from(s.instanceConfig)
        prefix = c?.short ?? "KF"
      }

      let playerId: string | undefined
      if (input.role === "jugador") playerId = await this.reserveRosterSpot(tx, input)

      let code = ""
      for (let i = 0; i < 6 && !code; i++) {
        const candidate = `${prefix}-${randomInt(1000, 10000)}`
        const [taken] = await tx.select({ code: s.invites.code }).from(s.invites).where(eq(s.invites.code, candidate))
        if (!taken) code = candidate
      }
      if (!code) throw new AppError(503, "sin_codigo", "No se pudo generar el código. Intenta de nuevo.")

      const [invite] = await tx
        .insert(s.invites)
        .values({ code, name: input.name, contact, role: input.role, teamId: input.teamId ?? null, playerId: playerId ?? null, createdBy: actor.userId, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) })
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "invite", entityId: code, action: "invito", after: { name: input.name, role: input.role, teamId: input.teamId } })

      const link = `${this.env.WEB_ORIGIN}/registro?codigo=${code}`
      const to = contact.includes("@") ? { email: contact, name: input.name } : { phone: contact, name: input.name }
      await this.messenger.send(to, `${actor.name} te invitó como ${ROLE_LABEL[input.role]}${teamName ? ` de ${teamName}` : ""}. Crea tu cuenta: ${link} (código ${code})`)
      return { ...invite!, link }
    })
  }

  /** Ficha y alta pendiente en la temporada abierta del equipo, respetando cupo y fecha límite. */
  private async reserveRosterSpot(tx: Parameters<Parameters<Database["transaction"]>[0]>[0], input: z.infer<typeof CreateInvite>) {
    const [st] = await tx
      .select({ id: s.seasonTeams.id, seasonId: s.seasonTeams.seasonId, config: s.seasons.config })
      .from(s.seasonTeams)
      .innerJoin(s.seasons, eq(s.seasons.id, s.seasonTeams.seasonId))
      .where(and(eq(s.seasonTeams.teamId, input.teamId!), ne(s.seasons.status, "cerrada"), eq(s.seasonTeams.status, "inscrito")))
      .limit(1)
    if (!st) throw conflict("equipo_sin_temporada", "El equipo no está inscrito en una temporada abierta")
    const config = SeasonConfig.parse(st.config)
    if (config.roster.changesUntil && (await localToday(tx)) > config.roster.changesUntil) {
      throw conflict("fuera_de_plazo", `El plazo para altas terminó el ${config.roster.changesUntil}`)
    }
    const count = await tx.$count(s.rosters, and(eq(s.rosters.seasonTeamId, st.id), isNull(s.rosters.leftAt)))
    if (count >= config.roster.maxPlayers) throw conflict("plantel_lleno", `El plantel ya tiene el máximo de ${config.roster.maxPlayers} jugadores`)
    const [player] = await tx.insert(s.players).values({ name: input.name, position: input.position ?? null }).returning({ id: s.players.id })
    await tx.insert(s.rosters).values({ seasonTeamId: st.id, seasonId: st.seasonId, playerId: player!.id, number: input.number!, position: input.position ?? null, status: "pendiente" })
    return player!.id
  }

  async preview(code: string) {
    const [row] = await this.db
      .select({ code: s.invites.code, name: s.invites.name, role: s.invites.role, expiresAt: s.invites.expiresAt, usedAt: s.invites.usedAt, team: s.teams.name, teamShort: s.teams.short, by: s.users.name })
      .from(s.invites)
      .leftJoin(s.teams, eq(s.teams.id, s.invites.teamId))
      .leftJoin(s.users, eq(s.users.id, s.invites.createdBy))
      .where(eq(s.invites.code, code.toUpperCase()))
    if (!row) throw notFound("esa invitación")
    return { ...row, status: row.usedAt ? "usada" : row.expiresAt < new Date() ? "vencida" : "vigente" }
  }

  async accept(code: string, input: z.infer<typeof AcceptInvite>, m: Meta) {
    const passwordHash = await hashPassword(input.password)
    return this.db.transaction(async (tx) => {
      const [inv] = await tx.select().from(s.invites).where(eq(s.invites.code, code)).for("update")
      if (!inv) throw notFound("esa invitación")
      if (inv.usedAt) throw conflict("invitacion_usada", "Esa invitación ya se usó. Si es tuya, entra con tu correo.")
      if (inv.expiresAt < new Date()) throw new AppError(410, "invitacion_vencida", "La invitación venció. Pide una nueva.")
      if (inv.role === "jugador" && !input.birthDate) throw badRequest("datos_invalidos", "Falta la fecha de nacimiento", { birthDate: "Obligatoria para jugadores" })
      // ROADMAP 4.6: foto obligatoria; el árbitro la usa en el pase de lista
      if (inv.role === "jugador") {
        if (!input.photoId) throw badRequest("datos_invalidos", "Falta tu foto", { photoId: "La foto es obligatoria para jugadores" })
        await this.files.assertFile(input.photoId, "foto_jugador")
      }

      const [user] = await tx.insert(s.users).values({ name: input.name, email: input.email, phone: input.phone, passwordHash }).returning({ id: s.users.id })
      const userId = user!.id
      if (inv.role === "admin" || inv.role === "arbitro" || inv.role === "asistente") {
        await tx.insert(s.userRoles).values({ userId, role: inv.role, grantedBy: inv.createdBy })
      } else if ((inv.role === "dt" || inv.role === "delegado") && inv.teamId) {
        await tx.insert(s.teamStaff).values({ teamId: inv.teamId, userId, role: inv.role })
      } else if (inv.role === "jugador" && inv.playerId) {
        await tx
          .update(s.players)
          .set({ userId, name: input.name, birthDate: input.birthDate ?? null, photoFileId: input.photoId ?? null })
          .where(eq(s.players.id, inv.playerId))
      }
      await tx.update(s.invites).set({ usedBy: userId, usedAt: new Date() }).where(eq(s.invites.code, code))
      await this.notifications.toRole(tx, "admin", {
        kind: "aviso",
        title: inv.role === "jugador" ? "Registro por validar" : "Nueva cuenta",
        body: `${input.name} aceptó su invitación como ${ROLE_LABEL[inv.role]}.`,
        href: inv.role === "jugador" ? "/admin/usuarios?tab=validar" : "/admin/usuarios",
      })
      await this.audit.log(tx, { userId, entity: "invite", entityId: code, action: "acepto_invitacion", after: { role: inv.role } })
      return this.auth.openSession(userId, m, inv.role, tx)
    })
  }

  list() {
    return this.db
      .select({ code: s.invites.code, name: s.invites.name, contact: s.invites.contact, role: s.invites.role, teamId: s.invites.teamId, team: s.teams.name, createdAt: s.invites.createdAt, expiresAt: s.invites.expiresAt, usedAt: s.invites.usedAt, createdBy: s.users.name })
      .from(s.invites)
      .leftJoin(s.teams, eq(s.teams.id, s.invites.teamId))
      .leftJoin(s.users, eq(s.users.id, s.invites.createdBy))
      .orderBy(desc(s.invites.createdAt))
      .limit(200)
  }

  /** Cancela una invitación sin usar. Si era de jugador, borra la ficha y el alta pendiente que creó. */
  async revoke(actor: AuthContext, code: string) {
    await this.db.transaction(async (tx) => {
      const [inv] = await tx.select().from(s.invites).where(eq(s.invites.code, code)).for("update")
      if (!inv) throw notFound("esa invitación")
      if (inv.usedAt) throw conflict("invitacion_usada", "La invitación ya se usó")
      if (actor.role !== "admin" && inv.createdBy !== actor.userId) throw forbidden()
      await tx.delete(s.invites).where(eq(s.invites.code, code))
      if (inv.playerId) {
        await tx.delete(s.rosters).where(and(eq(s.rosters.playerId, inv.playerId), eq(s.rosters.status, "pendiente")))
        await tx.delete(s.players).where(and(eq(s.players.id, inv.playerId), isNull(s.players.userId)))
      }
      await this.audit.log(tx, { userId: actor.userId, entity: "invite", entityId: code, action: "cancelo_invitacion" })
    })
  }
}

const CodeParam = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,4}-\d{4,6}$/)

@Controller("invites")
export class InvitesController {
  constructor(
    @Inject(InvitesService) private readonly invites: InvitesService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Roles("admin", "dt")
  @Post()
  create(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.invites.create(a, parse(CreateInvite, body))
  }

  @Roles("admin")
  @Get()
  list() {
    return this.invites.list()
  }

  @Public()
  @Get(":code")
  preview(@Param("code") code: string) {
    return this.invites.preview(parse(CodeParam, code))
  }

  @Public()
  @Post(":code/accept")
  @HttpCode(201)
  async accept(@Param("code") code: string, @Body() body: unknown, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const c = parse(CodeParam, code)
    const input = parse(AcceptInvite, { ...(body as object), code: c })
    setSessionCookies(reply, this.env, await this.invites.accept(c, input, meta(req)))
    return { ok: true }
  }

  @Roles("admin", "dt")
  @Delete(":code")
  @HttpCode(204)
  revoke(@Auth() a: AuthContext, @Param("code") code: string) {
    return this.invites.revoke(a, parse(CodeParam, code))
  }
}
