import { z } from "zod"

/** Variables de entorno de la instancia (ROADMAP 8.2: todo lo que cambia entre dueños va aquí). */
export const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().url(),
  /** Firma de los tokens de acceso. Mínimo 32 caracteres aleatorios. */
  JWT_SECRET: z.string().min(32),
  /** Pimienta para guardar los códigos OTP. Mínimo 32 caracteres. */
  OTP_SECRET: z.string().min(32),
  /** Origen del front, p. ej. https://lastkt.kaibilfootball.com */
  WEB_ORIGIN: z.string().url(),
  /** Prefijo con el que el navegador ve la API (p. ej. "/api" detrás de Caddy). Define la ruta de la cookie de refresh. */
  API_BASE_PATH: z
    .string()
    .regex(/^(\/[a-z0-9-]+)*$/)
    .default(""),
  /** Cookies solo por HTTPS (desactivar únicamente en desarrollo local) */
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  MIGRATE_ON_BOOT: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  ACCESS_TTL_MIN: z.coerce.number().int().min(1).max(60).default(15),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
})
export type Env = z.infer<typeof Env>

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = Env.safeParse(source)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")
    throw new Error(`Configuración inválida:\n${issues}`)
  }
  return parsed.data
}
