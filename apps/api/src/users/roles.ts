import { and, eq, isNull, ne } from "drizzle-orm"
import { schema as s } from "@kaibil/db"
import type { Role } from "@kaibil/contracts"
import type { Executor } from "../common/db"

const ORDER: Role[] = ["admin", "asistente", "arbitro", "dt", "delegado", "jugador", "soporte"]

/**
 * Roles efectivos de una cuenta (ROADMAP 3.3: por contexto).
 * - admin, árbitro, asistente, soporte: user_roles
 * - dt, delegado: team_staff
 * - jugador: ficha ligada a la cuenta con alta vigente en una temporada abierta
 */
export async function rolesOf(db: Executor, userId: string): Promise<{ roles: Role[]; teamIds: string[]; playerId: string | null }> {
  const [instance, staff, player] = await Promise.all([
    db.select({ role: s.userRoles.role }).from(s.userRoles).where(eq(s.userRoles.userId, userId)),
    db.select({ teamId: s.teamStaff.teamId, role: s.teamStaff.role }).from(s.teamStaff).where(eq(s.teamStaff.userId, userId)),
    db.select({ id: s.players.id }).from(s.players).where(eq(s.players.userId, userId)).limit(1),
  ])
  const roles = new Set<Role>(instance.map((r) => r.role))
  for (const st of staff) roles.add(st.role)
  const playerId = player[0]?.id ?? null
  if (playerId) {
    const active = await db
      .select({ id: s.rosters.id })
      .from(s.rosters)
      .innerJoin(s.seasons, eq(s.seasons.id, s.rosters.seasonId))
      .where(and(eq(s.rosters.playerId, playerId), isNull(s.rosters.leftAt), ne(s.seasons.status, "cerrada")))
      .limit(1)
    if (active.length) roles.add("jugador")
  }
  return { roles: ORDER.filter((r) => roles.has(r)), teamIds: [...new Set(staff.map((x) => x.teamId))], playerId }
}
