import { Inject, Injectable } from "@nestjs/common"
import { and, desc, eq, ilike, lt, or, type SQL } from "drizzle-orm"
import { schema as s, type Database } from "@kaibil/db"
import type { Executor } from "../common/db"
import { DB } from "../common/tokens"

export type AuditEntry = {
  userId: string | null
  entity: string
  entityId: string
  action: string
  before?: unknown
  after?: unknown
  reason?: string
}

/** ROADMAP 3.3: quién, cuándo y qué cambió. Se escribe dentro de la misma transacción que el cambio. */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async log(tx: Executor, e: AuditEntry) {
    await tx.insert(s.auditLog).values({ ...e, before: e.before ?? null, after: e.after ?? null, reason: e.reason ?? null })
  }

  async list(q: { entity?: string; userId?: string; search?: string; before?: number; limit: number }) {
    const where: SQL[] = []
    if (q.entity) where.push(eq(s.auditLog.entity, q.entity))
    if (q.userId) where.push(eq(s.auditLog.userId, q.userId))
    if (q.before) where.push(lt(s.auditLog.id, q.before))
    if (q.search) where.push(or(ilike(s.auditLog.action, `%${q.search}%`), ilike(s.auditLog.reason, `%${q.search}%`), ilike(s.users.name, `%${q.search}%`))!)
    const rows = await this.db
      .select({
        id: s.auditLog.id,
        at: s.auditLog.createdAt,
        userId: s.auditLog.userId,
        who: s.users.name,
        entity: s.auditLog.entity,
        entityId: s.auditLog.entityId,
        action: s.auditLog.action,
        before: s.auditLog.before,
        after: s.auditLog.after,
        reason: s.auditLog.reason,
      })
      .from(s.auditLog)
      .leftJoin(s.users, eq(s.users.id, s.auditLog.userId))
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(s.auditLog.id))
      .limit(q.limit + 1)
    const items = rows.slice(0, q.limit)
    return { items, nextCursor: rows.length > q.limit ? String(items[items.length - 1]!.id) : null }
  }
}
