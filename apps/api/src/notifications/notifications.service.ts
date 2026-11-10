import { Inject, Injectable } from "@nestjs/common"
import { and, desc, eq, inArray, isNull, lt, type SQL } from "drizzle-orm"
import { schema as s, type Database } from "@kaibil/db"
import type { Executor } from "../common/db"
import { DB } from "../common/tokens"

type Payload = { kind: "partido" | "aviso" | "resultado"; title: string; body: string; href?: string }

/** Avisos dentro de la app, uno por destinatario (no por rol). */
@Injectable()
export class NotificationsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async toUsers(tx: Executor, userIds: string[], p: Payload) {
    const ids = [...new Set(userIds)]
    if (!ids.length) return
    await tx.insert(s.notifications).values(ids.map((userId) => ({ userId, ...p, href: p.href ?? null })))
  }

  /** A todas las cuentas activas con un rol de instancia (admin, árbitro…). */
  async toRole(tx: Executor, role: "admin" | "arbitro" | "asistente", p: Payload) {
    const rows = await tx
      .select({ id: s.users.id })
      .from(s.userRoles)
      .innerJoin(s.users, eq(s.users.id, s.userRoles.userId))
      .where(and(eq(s.userRoles.role, role), eq(s.users.active, true)))
    await this.toUsers(
      tx,
      rows.map((r) => r.id),
      p,
    )
  }

  async list(userId: string, q: { cursor?: string; limit: number; unread?: boolean }) {
    const where: SQL[] = [eq(s.notifications.userId, userId)]
    if (q.cursor) where.push(lt(s.notifications.id, q.cursor))
    if (q.unread) where.push(isNull(s.notifications.readAt))
    const rows = await this.db
      .select()
      .from(s.notifications)
      .where(and(...where))
      .orderBy(desc(s.notifications.id))
      .limit(q.limit + 1)
    const items = rows.slice(0, q.limit)
    const unread = await this.db.$count(s.notifications, and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt)))
    return { items, nextCursor: rows.length > q.limit ? items[items.length - 1]!.id : null, unread }
  }

  async markRead(userId: string, ids?: string[]) {
    const where = [eq(s.notifications.userId, userId), isNull(s.notifications.readAt)]
    if (ids?.length) where.push(inArray(s.notifications.id, ids))
    await this.db
      .update(s.notifications)
      .set({ readAt: new Date() })
      .where(and(...where))
  }
}
