import { Body, Controller, Get, Inject, Injectable, Param, Patch, Query } from "@nestjs/common"
import { and, asc, eq, gt, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { email, name, phone, Role } from "@kaibil/contracts"
import { Auth, Roles, type AuthContext } from "../common/auth-context"
import { badRequest, conflict, notFound } from "../common/errors"
import { DB } from "../common/tokens"
import { parse } from "../common/validate"
import { AuditService } from "../audit/audit.service"
import { AuthService } from "../auth/auth.service"
import { rolesOf } from "./roles"

const InstanceRole = z.enum(["admin", "arbitro", "asistente"])

export const UpdateUser = z.object({
  roles: z.array(InstanceRole).max(3).optional(),
  active: z.boolean().optional(),
})

export const UpdateMe = z.object({
  name: name().optional(),
  email: email.optional(),
  phone: phone.optional(),
  prefs: z.object({ whatsapp: z.boolean(), email: z.boolean(), push: z.boolean() }).optional(),
})

const ListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  role: Role.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

@Injectable()
export class UsersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  /** Lista para el administrador, ordenada por nombre. Cursor = nombre|id del último. */
  async list(q: z.infer<typeof ListQuery>) {
    const where: SQL[] = []
    if (q.q) where.push(or(ilike(s.users.name, `%${q.q}%`), ilike(s.users.email, `%${q.q}%`), ilike(s.users.phone, `%${q.q.replace(/\D/g, "") || q.q}%`))!)
    if (q.role) {
      if (["admin", "arbitro", "asistente", "soporte"].includes(q.role)) where.push(sql`exists (select 1 from ${s.userRoles} where ${s.userRoles.userId} = ${s.users.id} and ${s.userRoles.role} = ${q.role})`)
      else if (q.role === "dt" || q.role === "delegado") where.push(sql`exists (select 1 from ${s.teamStaff} where ${s.teamStaff.userId} = ${s.users.id} and ${s.teamStaff.role} = ${q.role})`)
      else where.push(sql`exists (select 1 from ${s.players} where ${s.players.userId} = ${s.users.id})`)
    }
    if (q.cursor) {
      const [n, id] = q.cursor.split("|")
      where.push(or(gt(s.users.name, n!), and(eq(s.users.name, n!), gt(s.users.id, id!)))!)
    }
    const rows = await this.db
      .select({ id: s.users.id, name: s.users.name, email: s.users.email, phone: s.users.phone, active: s.users.active, createdAt: s.users.createdAt })
      .from(s.users)
      .where(where.length ? and(...where) : undefined)
      .orderBy(asc(s.users.name), asc(s.users.id))
      .limit(q.limit + 1)
    const page = rows.slice(0, q.limit)
    const items = await Promise.all(page.map(async (u) => ({ ...u, ...(await rolesOf(this.db, u.id)) })))
    const last = page[page.length - 1]
    return { items, nextCursor: rows.length > q.limit && last ? `${last.name}|${last.id}` : null }
  }

  /** Roles de instancia y activación. Siempre debe quedar al menos un administrador activo. */
  async update(actor: AuthContext, userId: string, input: z.infer<typeof UpdateUser>) {
    return this.db.transaction(async (tx) => {
      const [user] = await tx.select().from(s.users).where(eq(s.users.id, userId)).for("update")
      if (!user) throw notFound("ese usuario")
      const before = { roles: (await tx.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, userId))).map((r) => r.role), active: user.active }
      const self = actor.userId === userId
      if (self && input.active === false) throw badRequest("no_desactivarse", "No puedes desactivar tu propia cuenta")
      if (self && input.roles && !input.roles.includes("admin")) throw badRequest("no_quitarse_admin", "No puedes quitarte el rol de administrador")

      const losesAdmin = before.roles.includes("admin") && ((input.roles && !input.roles.includes("admin")) || input.active === false)
      if (losesAdmin) {
        await tx.execute(sql`select pg_advisory_xact_lock(7310002)`)
        const others = await tx
          .select({ id: s.users.id })
          .from(s.userRoles)
          .innerJoin(s.users, eq(s.users.id, s.userRoles.userId))
          .where(and(eq(s.userRoles.role, "admin"), eq(s.users.active, true), ne(s.users.id, userId)))
          .limit(1)
        if (!others.length) throw conflict("ultimo_admin", "Debe quedar al menos un administrador activo")
      }

      if (input.roles) {
        const keep = input.roles
        const remove = before.roles.filter((r) => (InstanceRole.options as string[]).includes(r) && !keep.includes(r as never))
        if (remove.length) {
          await tx.delete(s.userRoles).where(and(eq(s.userRoles.userId, userId), inArray(s.userRoles.role, remove)))
          // Quien pierde un rol pierde las sesiones que lo usaban
          await tx
            .update(s.sessions)
            .set({ revokedAt: new Date() })
            .where(and(eq(s.sessions.userId, userId), isNull(s.sessions.revokedAt), inArray(s.sessions.activeRole, remove)))
        }
        const add = keep.filter((r) => !before.roles.includes(r))
        if (add.length) await tx.insert(s.userRoles).values(add.map((role) => ({ userId, role, grantedBy: actor.userId })))
      }
      if (input.active !== undefined && input.active !== user.active) {
        await tx.update(s.users).set({ active: input.active }).where(eq(s.users.id, userId))
        if (!input.active) await this.auth.revokeAll(userId, tx)
      }
      const after = { roles: (await tx.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, userId))).map((r) => r.role), active: input.active ?? user.active }
      await this.audit.log(tx, { userId: actor.userId, entity: "user", entityId: userId, action: "actualizo_usuario", before, after })
      return { id: userId, ...after }
    })
  }

  async updateMe(userId: string, input: z.infer<typeof UpdateMe>) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select({ name: s.users.name, email: s.users.email, phone: s.users.phone, prefs: s.users.prefs }).from(s.users).where(eq(s.users.id, userId))
      const [after] = await tx.update(s.users).set(input).where(eq(s.users.id, userId)).returning({ name: s.users.name, email: s.users.email, phone: s.users.phone, prefs: s.users.prefs })
      // La ficha de jugador lleva el mismo nombre que la cuenta
      if (input.name) await tx.update(s.players).set({ name: input.name }).where(eq(s.players.userId, userId))
      await this.audit.log(tx, { userId, entity: "user", entityId: userId, action: "actualizo_perfil", before, after })
      return after!
    })
  }
}

@Controller()
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Roles("admin")
  @Get("users")
  list(@Query() q: unknown) {
    return this.users.list(parse(ListQuery, q))
  }

  @Roles("admin")
  @Patch("users/:id")
  update(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.users.update(a, parse(z.uuid(), id), parse(UpdateUser, body))
  }

  @Patch("me")
  async updateMe(@Auth() a: AuthContext, @Body() body: unknown) {
    await this.users.updateMe(a.userId, parse(UpdateMe, body))
    return this.auth.sessionUser(a.userId, a.role)
  }
}
