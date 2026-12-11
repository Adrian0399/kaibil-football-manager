import { sql } from "drizzle-orm"
import type { Executor } from "./db"

/**
 * Fecha de hoy (YYYY-MM-DD) en la zona horaria de la instancia.
 * No usar `new Date().toISOString()`: en Monterrey, después de las 6 pm ya es mañana en UTC
 * (una fecha límite "hasta el 10" cerraría a las 6 pm del 10).
 */
export async function localToday(db: Executor): Promise<string> {
  const rows = (await db.execute(sql`select to_char(now() at time zone coalesce((select timezone from instance_config limit 1), 'America/Monterrey'), 'YYYY-MM-DD') as d`)) as unknown as { d: string }[]
  return rows[0]!.d
}
