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
  STORAGE_DRIVER: z.enum(["fs", "s3"]).default("fs"),
  /** Carpeta de archivos con STORAGE_DRIVER=fs (un volumen de Docker en producción) */
  STORAGE_DIR: z.string().default("./storage"),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: z.string().url().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  ACCESS_TTL_MIN: z.coerce.number().int().min(1).max(60).default(15),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
})
export type Env = z.infer<typeof Env>

const S3_REQUIRED = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = Env.safeParse(source)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")
    throw new Error(`Configuración inválida:\n${issues}`)
  }
  if (parsed.data.STORAGE_DRIVER === "s3") {
    const missing = S3_REQUIRED.filter((k) => !parsed.data[k])
    if (missing.length) throw new Error(`Configuración inválida:\n  Con STORAGE_DRIVER=s3 faltan: ${missing.join(", ")}`)
  }
  return parsed.data
}
