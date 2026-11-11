import { Inject, Injectable } from "@nestjs/common"
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm"
import type { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import type { ChargeInput, PaymentsQuery } from "@kaibil/contracts"
import type { AuthContext } from "../common/auth-context"
import { conflict, forbidden, notFound } from "../common/errors"
import type { Executor } from "../common/db"
import { DB } from "../common/tokens"
import { AuditService } from "../audit/audit.service"

/** "Vencido" no se guarda: es un pendiente con fecha límite pasada (sin tareas programadas). */
const statusExpr = sql<string>`case when ${s.payments.status} = 'pendiente' and ${s.payments.dueDate} < (now() at time zone (select timezone from instance_config limit 1))::date then 'vencido' else ${s.payments.status}::text end`

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private select(db: Executor = this.db) {
    return db
      .select({
        id: s.payments.id,
        seasonTeamId: s.payments.seasonTeamId,
        team: s.teams.name,
        seasonId: s.seasonTeams.seasonId,
        concept: s.payments.concept,
        description: s.payments.description,
        amount: s.payments.amount,
        status: statusExpr,
        dueDate: s.payments.dueDate,
        method: s.payments.method,
        paidAt: s.payments.paidAt,
        matchId: s.payments.matchId,
        createdAt: s.payments.createdAt,
      })
      .from(s.payments)
      .innerJoin(s.seasonTeams, eq(s.seasonTeams.id, s.payments.seasonTeamId))
      .innerJoin(s.teams, eq(s.teams.id, s.seasonTeams.teamId))
  }

  list(q: z.infer<typeof PaymentsQuery>) {
    const where: SQL[] = []
    if (q.seasonId) where.push(eq(s.seasonTeams.seasonId, q.seasonId))
    if (q.seasonTeamId) where.push(eq(s.payments.seasonTeamId, q.seasonTeamId))
    if (q.status) where.push(sql`${statusExpr} = ${q.status}`)
    return this.select()
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(s.payments.createdAt))
      .limit(500)
  }

  /** Estado de cuenta de un equipo: el admin o su cuerpo técnico. */
  async account(actor: AuthContext, seasonTeamId: string) {
    if (actor.role !== "admin") {
      const [own] = await this.db
        .select()
        .from(s.teamStaff)
        .innerJoin(s.seasonTeams, eq(s.seasonTeams.teamId, s.teamStaff.teamId))
        .where(and(eq(s.seasonTeams.id, seasonTeamId), eq(s.teamStaff.userId, actor.userId)))
      if (!own) throw forbidden()
    }
    const items = await this.select().where(eq(s.payments.seasonTeamId, seasonTeamId)).orderBy(asc(s.payments.createdAt))
    const owed = items.filter((i) => i.status === "pendiente" || i.status === "vencido").reduce((n, i) => n + i.amount, 0)
    return { seasonTeamId, owed, overdue: items.some((i) => i.status === "vencido"), items }
  }

  /** Resumen por temporada: cobrado, por cobrar, vencido y saldo por equipo. */
  async summary(seasonId: string) {
    const rows = await this.select().where(eq(s.seasonTeams.seasonId, seasonId))
    const sum = (st: string) => rows.filter((r) => r.status === st).reduce((n, r) => n + r.amount, 0)
    const teams = new Map<string, { seasonTeamId: string; team: string; owed: number; overdue: boolean; paid: number }>()
    for (const r of rows) {
      const t = teams.get(r.seasonTeamId) ?? { seasonTeamId: r.seasonTeamId, team: r.team, owed: 0, overdue: false, paid: 0 }
      if (r.status === "pendiente" || r.status === "vencido") t.owed += r.amount
      if (r.status === "vencido") t.overdue = true
      if (r.status === "pagado") t.paid += r.amount
      teams.set(r.seasonTeamId, t)
    }
    return { paid: sum("pagado"), pending: sum("pendiente"), overdue: sum("vencido"), teams: [...teams.values()].sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.owed - a.owed) }
  }

  async charge(actor: AuthContext, input: z.infer<typeof ChargeInput>) {
    return this.db.transaction(async (tx) => {
      const [st] = await tx.select({ id: s.seasonTeams.id }).from(s.seasonTeams).where(eq(s.seasonTeams.id, input.seasonTeamId))
      if (!st) throw notFound("ese equipo en la temporada")
      const [p] = await tx.insert(s.payments).values({ ...input, dueDate: input.dueDate ?? null }).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "payment", entityId: p!.id, action: "cargo", after: p })
      return p!
    })
  }

  /** Registro manual de un pago en efectivo, transferencia o tarjeta (ROADMAP 4.14). */
  async pay(actor: AuthContext, id: string, method: "efectivo" | "transferencia" | "tarjeta") {
    return this.db.transaction(async (tx) => {
      const [p] = await tx.select().from(s.payments).where(eq(s.payments.id, id)).for("update")
      if (!p) throw notFound("ese cargo")
      if (p.status !== "pendiente") throw conflict("cargo_cerrado", p.status === "pagado" ? "Ese cargo ya está pagado" : "Ese cargo está cancelado")
      const [after] = await tx.update(s.payments).set({ status: "pagado", method, paidAt: new Date(), receivedBy: actor.userId }).where(eq(s.payments.id, id)).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "payment", entityId: id, action: "registro_pago", before: p, after })
      return after!
    })
  }

  async cancel(actor: AuthContext, id: string, reason: string) {
    return this.db.transaction(async (tx) => {
      const [p] = await tx.select().from(s.payments).where(eq(s.payments.id, id)).for("update")
      if (!p) throw notFound("ese cargo")
      if (p.status !== "pendiente") throw conflict("cargo_cerrado", "Solo se cancelan cargos pendientes")
      await tx.update(s.payments).set({ status: "cancelado" }).where(eq(s.payments.id, id))
      await this.audit.log(tx, { userId: actor.userId, entity: "payment", entityId: id, action: "cancelo_cargo", before: p, reason })
    })
  }
}
