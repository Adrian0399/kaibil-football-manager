import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://kaibil:kaibil@localhost:5433/Football-TKT" },
  strict: true,
  verbose: true,
})
