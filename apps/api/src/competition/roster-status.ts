import { and, eq, gt, isNull, ne } from "drizzle-orm"
import { schema as s } from "@kaibil/db"
import type { Executor } from "../common/db"

/** El estado del plantel refleja las sanciones activas: se recalcula, nunca se acumula a mano. */
export async function syncRosterStatus(tx: Executor, seasonId: string, playerIds: string[]) {
  for (const pid of new Set(playerIds)) {
    const active = await tx.$count(s.sanctions, and(eq(s.sanctions.seasonId, seasonId), eq(s.sanctions.playerId, pid), gt(s.sanctions.remaining, 0), isNull(s.sanctions.liftedAt)))
    if (active) await tx.update(s.rosters).set({ status: "suspendido" }).where(and(eq(s.rosters.playerId, pid), eq(s.rosters.seasonId, seasonId), isNull(s.rosters.leftAt), ne(s.rosters.status, "pendiente")))
    else await tx.update(s.rosters).set({ status: "activo" }).where(and(eq(s.rosters.playerId, pid), eq(s.rosters.seasonId, seasonId), isNull(s.rosters.leftAt), eq(s.rosters.status, "suspendido")))
  }
}
