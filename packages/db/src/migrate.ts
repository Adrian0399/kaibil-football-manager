import { migrate } from "drizzle-orm/postgres-js/migrator"
import { fileURLToPath } from "node:url"
import { createDb } from "./index"

/**
 * Aplica las migraciones pendientes. Se ejecuta al arrancar cada versión nueva de la instancia (ROADMAP 8.1).
 * Las migraciones solo agregan: nunca se edita una que ya salió (ROADMAP 10.2.8).
 */
export async function runMigrations(url = process.env.DATABASE_URL) {
  const db = createDb(url)
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)) })
  } finally {
    await db.$client.end()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMigrations()
  console.log("Migraciones aplicadas")
}
