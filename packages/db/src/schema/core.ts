import { sql } from "drizzle-orm"
import { bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import type { ModuleId } from "@kaibil/contracts"
import { notificationKindEnum, otpPurposeEnum, packageEnum, roleEnum } from "./enums"

/** uuid v7 nativo de PostgreSQL 18: ordenable por tiempo. */
export const pk = () => uuid("id").primaryKey().default(sql`uuidv7()`)
export const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())

// ---------------------------------------------------------------- archivos (MinIO / S3)

export const files = pgTable("files", {
  id: pk(),
  /** Llave en el almacenamiento (volumen local o bucket S3) */
  key: text("key").notNull().unique(),
  /** foto_jugador, escudo, sede… (ver FilePurpose en @kaibil/contracts) */
  purpose: text("purpose").notNull(),
  /** Los privados (identificaciones) solo los ve el administrador y quien los subió */
  public: boolean("public").notNull().default(true),
  mime: text("mime").notNull(),
  bytes: integer("bytes").notNull(),
  width: smallint("width"),
  height: smallint("height"),
  uploadedBy: uuid("uploaded_by"),
  createdAt: createdAt(),
})

// ---------------------------------------------------------------- instancia (una sola fila)

export const instanceConfig = pgTable(
  "instance_config",
  {
    id: smallint("id").primaryKey().default(1),
    name: text("name").notNull(),
    short: text("short").notNull(),
    color: text("color").notNull(),
    logoFileId: uuid("logo_file_id").references(() => files.id, { onDelete: "set null" }),
    city: text("city").notNull().default(""),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    timezone: text("timezone").notNull().default("America/Monterrey"),
    currency: text("currency").notNull().default("MXN"),
    package: packageEnum("package").notNull().default("pro"),
    modules: jsonb("modules").$type<Record<ModuleId, boolean>>().notNull(),
    /** Cuotas en centavos */
    fees: jsonb("fees").$type<{ inscripcion: number; arbitraje: number; roja: number; amarilla: number }>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [check("instance_config_single_row", sql`${t.id} = 1`)],
)

// ---------------------------------------------------------------- usuarios y sesiones

export const users = pgTable(
  "users",
  {
    id: pk(),
    name: text("name").notNull(),
    /** Guardado en minúsculas (lo normaliza el contrato) */
    email: text("email").notNull(),
    /** 10 dígitos */
    phone: text("phone").notNull(),
    passwordHash: text("password_hash").notNull(),
    photoFileId: uuid("photo_file_id").references(() => files.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    prefs: jsonb("prefs").$type<{ whatsapp: boolean; email: boolean; push: boolean }>().notNull().default({ whatsapp: true, email: true, push: false }),
    failedLogins: smallint("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(sql`lower(${t.email})`), uniqueIndex("users_phone_unique").on(t.phone)],
)

/** Roles de instancia: admin, árbitro, asistente, soporte. DT y jugador salen de staff y plantel. */
export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] }), check("user_roles_instance_only", sql`${t.role} in ('admin', 'arbitro', 'asistente', 'soporte')`)],
)

/** Refresh tokens. Solo se guarda el hash. */
export const sessions = pgTable(
  "sessions",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    activeRole: roleEnum("active_role").notNull(),
    userAgent: text("user_agent"),
    ip: text("ip"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
)

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: otpPurposeEnum("purpose").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: smallint("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("otp_user_idx").on(t.userId, t.purpose)],
)

// ---------------------------------------------------------------- avisos y auditoría

export const notifications = pgTable(
  "notifications",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: notificationKindEnum("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_unread_idx").on(t.userId, t.createdAt).where(sql`${t.readAt} is null`)],
)

/** ROADMAP 3.3: toda acción sensible queda registrada con antes y después. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId), index("audit_created_idx").on(t.createdAt)],
)
