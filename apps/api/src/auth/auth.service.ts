import { Inject, Injectable } from "@nestjs/common"
import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm"
import { jwtVerify, SignJWT } from "jose"
import { schema as s, type Database } from "@kaibil/db"
import type { Role, SessionUser } from "@kaibil/contracts"
import { AppError, badRequest, forbidden, unauthorized } from "../common/errors"
import type { Executor } from "../common/db"
import { DB, ENV, MESSENGER } from "../common/tokens"
import type { Env } from "../env"
import { rolesOf } from "../users/roles"
import { AuditService } from "../audit/audit.service"
import { burnPasswordCheck, hashPassword, hmac, otpCode, randomToken, safeEqual, sha256, verifyPassword } from "./crypto"
import type { Messenger } from "./messenger"

export type Meta = { ip?: string; userAgent?: string }
export type Tokens = { access: string; refresh: string; accessMaxAge: number; refreshMaxAge: number }

const MAX_FAILED = 5
const LOCK_MINUTES = 15
const OTP_MINUTES = 10
const OTP_MAX_ATTEMPTS = 5
const OTP_RESEND_SECONDS = 60

/** Normaliza teléfono mexicano a 10 dígitos para buscar. */
const digits = (v: string) => v.replace(/\D/g, "").replace(/^52(?=\d{10}$)/, "")

@Injectable()
export class AuthService {
  private readonly key: Uint8Array

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(MESSENGER) private readonly messenger: Messenger,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {
    this.key = new TextEncoder().encode(env.JWT_SECRET)
  }

  // ---------------------------------------------------------------- búsqueda

  async findByIdentifier(identifier: string, db: Executor = this.db) {
    const id = identifier.trim().toLowerCase()
    const phone = digits(id)
    const [user] = await db
      .select()
      .from(s.users)
      .where(or(eq(sql`lower(${s.users.email})`, id), phone.length === 10 ? eq(s.users.phone, phone) : sql`false`))
      .limit(1)
    return user
  }

  // ---------------------------------------------------------------- sesiones

  /** Crea una sesión (refresh token guardado como hash) y devuelve los tokens. */
  async openSession(userId: string, meta: Meta, preferred?: Role, db: Executor = this.db): Promise<Tokens> {
    const { roles } = await rolesOf(db, userId)
    if (!roles.length) throw forbidden("Tu cuenta aún no tiene un rol asignado. Habla con el administrador.")
    const role = preferred && roles.includes(preferred) ? preferred : roles[0]!
    const refresh = randomToken()
    const [session] = await db
      .insert(s.sessions)
      .values({
        userId,
        tokenHash: sha256(refresh),
        activeRole: role,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        expiresAt: new Date(Date.now() + this.env.REFRESH_TTL_DAYS * 86_400_000),
      })
      .returning({ id: s.sessions.id })
    return this.tokens(userId, role, session!.id, refresh)
  }

  private async tokens(userId: string, role: Role, sessionId: string, refresh: string): Promise<Tokens> {
    const accessMaxAge = this.env.ACCESS_TTL_MIN * 60
    const access = await new SignJWT({ role, sid: sessionId })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${accessMaxAge}s`)
      .sign(this.key)
    return { access, refresh, accessMaxAge, refreshMaxAge: this.env.REFRESH_TTL_DAYS * 86_400 }
  }

  /**
   * Valida el token de acceso y que la sesión siga viva y la cuenta activa.
   * Revisar la sesión en cada petición permite cerrar sesión o desactivar una cuenta al instante.
   */
  async authenticate(access: string | undefined) {
    if (!access) return null
    let payload: { sub?: string; role?: Role; sid?: string }
    try {
      payload = (await jwtVerify(access, this.key, { algorithms: ["HS256"] })).payload as typeof payload
    } catch {
      return null
    }
    if (!payload.sub || !payload.sid || !payload.role) return null
    const [row] = await this.db
      .select({ name: s.users.name, active: s.users.active, revokedAt: s.sessions.revokedAt, role: s.sessions.activeRole })
      .from(s.sessions)
      .innerJoin(s.users, eq(s.users.id, s.sessions.userId))
      .where(and(eq(s.sessions.id, payload.sid), eq(s.sessions.userId, payload.sub)))
      .limit(1)
    if (!row || row.revokedAt || !row.active) return null
    return { userId: payload.sub, role: row.role, sessionId: payload.sid, name: row.name }
  }

  /**
   * Rota el refresh token. Si llega uno ya revocado, alguien lo robó o lo reusó:
   * se cierran todas las sesiones de esa cuenta.
   */
  async refresh(token: string | undefined, meta: Meta): Promise<Tokens> {
    if (!token) throw unauthorized()
    // La transacción devuelve el resultado en vez de lanzar: lo que registra (cierre de sesiones) debe quedar guardado
    const result = await this.db.transaction(async (tx): Promise<Tokens | "invalido" | "reuso"> => {
      const [session] = await tx.select().from(s.sessions).where(eq(s.sessions.tokenHash, sha256(token))).for("update").limit(1)
      if (!session) return "invalido"
      if (session.revokedAt) {
        await tx
          .update(s.sessions)
          .set({ revokedAt: new Date() })
          .where(and(eq(s.sessions.userId, session.userId), isNull(s.sessions.revokedAt)))
        await this.audit.log(tx, { userId: session.userId, entity: "session", entityId: session.id, action: "reuso_de_token", reason: "Se cerraron todas las sesiones" })
        return "reuso"
      }
      const [user] = await tx.select({ active: s.users.active }).from(s.users).where(eq(s.users.id, session.userId))
      if (session.expiresAt < new Date() || !user?.active) return "invalido"
      await tx.update(s.sessions).set({ revokedAt: new Date() }).where(eq(s.sessions.id, session.id))
      return this.openSession(session.userId, meta, session.activeRole, tx)
    })
    if (typeof result === "string") throw unauthorized("Tu sesión expiró. Vuelve a entrar.")
    return result
  }

  async logout(sessionId: string) {
    await this.db.update(s.sessions).set({ revokedAt: new Date() }).where(eq(s.sessions.id, sessionId))
  }

  async revokeAll(userId: string, db: Executor = this.db, except?: string) {
    const where = [eq(s.sessions.userId, userId), isNull(s.sessions.revokedAt)]
    await db
      .update(s.sessions)
      .set({ revokedAt: new Date() })
      .where(and(...where, except ? sql`${s.sessions.id} <> ${except}` : undefined))
  }

  async switchRole(sessionId: string, userId: string, role: Role): Promise<Tokens> {
    const { roles } = await rolesOf(this.db, userId)
    if (!roles.includes(role)) throw forbidden("No tienes ese rol")
    // Rota también el refresh token: el rol activo vive en la sesión
    return this.db.transaction(async (tx) => {
      await tx.update(s.sessions).set({ revokedAt: new Date() }).where(eq(s.sessions.id, sessionId))
      return this.openSession(userId, {}, role, tx)
    })
  }

  // ---------------------------------------------------------------- contraseña

  async login(identifier: string, password: string, meta: Meta): Promise<Tokens> {
    const generic = () => new AppError(401, "credenciales", "El correo, teléfono o contraseña no coinciden")
    const user = await this.findByIdentifier(identifier)
    if (!user) {
      await burnPasswordCheck(password)
      throw generic()
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError(429, "cuenta_bloqueada", `Demasiados intentos. Intenta de nuevo en ${Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000)} minutos o entra con un código.`)
    }
    const ok = await verifyPassword(user.passwordHash, password)
    if (!ok) {
      const failed = user.failedLogins + 1
      await this.db
        .update(s.users)
        .set(failed >= MAX_FAILED ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { failedLogins: failed })
        .where(eq(s.users.id, user.id))
      if (failed >= MAX_FAILED) await this.audit.log(this.db, { userId: user.id, entity: "user", entityId: user.id, action: "bloqueo_por_intentos" })
      throw generic()
    }
    if (!user.active) throw new AppError(403, "cuenta_inactiva", "Tu cuenta está desactivada. Habla con el administrador de la liga.")
    if (user.failedLogins || user.lockedUntil) await this.db.update(s.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(s.users.id, user.id))
    return this.openSession(user.id, meta)
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string) {
    const [user] = await this.db.select().from(s.users).where(eq(s.users.id, userId))
    if (!user || !(await verifyPassword(user.passwordHash, current))) throw badRequest("contrasena_actual", "La contraseña actual no coincide", { current: "No coincide" })
    await this.db.transaction(async (tx) => {
      await tx
        .update(s.users)
        .set({ passwordHash: await hashPassword(next) })
        .where(eq(s.users.id, userId))
      await this.revokeAll(userId, tx, sessionId)
      await this.audit.log(tx, { userId, entity: "user", entityId: userId, action: "cambio_de_contrasena" })
    })
  }

  // ---------------------------------------------------------------- códigos (OTP)

  private async issueOtp(userId: string, purpose: "login" | "reset") {
    const [last] = await this.db
      .select({ createdAt: s.otpCodes.createdAt })
      .from(s.otpCodes)
      .where(and(eq(s.otpCodes.userId, userId), eq(s.otpCodes.purpose, purpose)))
      .orderBy(desc(s.otpCodes.createdAt))
      .limit(1)
    if (last && Date.now() - last.createdAt.getTime() < OTP_RESEND_SECONDS * 1000) return null
    const code = otpCode()
    await this.db.transaction(async (tx) => {
      // Un solo código vigente por propósito
      await tx
        .update(s.otpCodes)
        .set({ usedAt: new Date() })
        .where(and(eq(s.otpCodes.userId, userId), eq(s.otpCodes.purpose, purpose), isNull(s.otpCodes.usedAt)))
      await tx.insert(s.otpCodes).values({ userId, purpose, codeHash: hmac(this.env.OTP_SECRET, code), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) })
    })
    return code
  }

  private async consumeOtp(userId: string, purpose: "login" | "reset", code: string) {
    // Igual que en refresh: el intento fallido se guarda aunque la respuesta sea un error
    const ok = await this.db.transaction(async (tx) => {
      const [otp] = await tx
        .select()
        .from(s.otpCodes)
        .where(and(eq(s.otpCodes.userId, userId), eq(s.otpCodes.purpose, purpose), isNull(s.otpCodes.usedAt), gt(s.otpCodes.expiresAt, new Date())))
        .orderBy(desc(s.otpCodes.createdAt))
        .for("update")
        .limit(1)
      if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) return false
      if (!safeEqual(otp.codeHash, hmac(this.env.OTP_SECRET, code))) {
        const attempts = otp.attempts + 1
        await tx
          .update(s.otpCodes)
          .set({ attempts, ...(attempts >= OTP_MAX_ATTEMPTS ? { usedAt: new Date() } : {}) })
          .where(eq(s.otpCodes.id, otp.id))
        return false
      }
      await tx.update(s.otpCodes).set({ usedAt: new Date() }).where(eq(s.otpCodes.id, otp.id))
      return true
    })
    if (!ok) throw new AppError(400, "codigo_invalido", "El código no es correcto o ya venció", { code: "Código no válido" })
  }

  /** Siempre responde igual, exista o no la cuenta (no revela quién está registrado). */
  async requestLoginCode(phone: string) {
    const user = await this.findByIdentifier(phone)
    if (!user?.active) return
    const code = await this.issueOtp(user.id, "login")
    if (code) await this.messenger.send({ phone: user.phone, name: user.name }, `Tu código para entrar es ${code}. Vence en ${OTP_MINUTES} minutos.`)
  }

  async loginWithCode(phone: string, code: string, meta: Meta) {
    const user = await this.findByIdentifier(phone)
    if (!user?.active) throw new AppError(400, "codigo_invalido", "El código no es correcto o ya venció", { code: "Código no válido" })
    await this.consumeOtp(user.id, "login", code)
    await this.db.update(s.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(s.users.id, user.id))
    return this.openSession(user.id, meta)
  }

  async requestReset(identifier: string) {
    const user = await this.findByIdentifier(identifier)
    if (!user?.active) return
    const code = await this.issueOtp(user.id, "reset")
    if (!code) return
    const viaEmail = identifier.includes("@")
    await this.messenger.send(viaEmail ? { email: user.email, name: user.name } : { phone: user.phone, name: user.name }, `Tu código para cambiar la contraseña es ${code}. Si no lo pediste, ignora este mensaje.`)
  }

  async resetPassword(identifier: string, code: string, password: string) {
    const user = await this.findByIdentifier(identifier)
    if (!user?.active) throw new AppError(400, "codigo_invalido", "El código no es correcto o ya venció", { code: "Código no válido" })
    await this.consumeOtp(user.id, "reset", code)
    await this.db.transaction(async (tx) => {
      await tx
        .update(s.users)
        .set({ passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null })
        .where(eq(s.users.id, user.id))
      await this.revokeAll(user.id, tx)
      await this.audit.log(tx, { userId: user.id, entity: "user", entityId: user.id, action: "restablecio_contrasena" })
    })
  }

  // ---------------------------------------------------------------- perfil de sesión

  async sessionUser(userId: string, activeRole: Role): Promise<SessionUser> {
    const [user] = await this.db.select().from(s.users).where(eq(s.users.id, userId))
    if (!user) throw unauthorized()
    const { roles, teamIds, playerId } = await rolesOf(this.db, userId)
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      photoUrl: user.photoFileId ? `/files/${user.photoFileId}` : null,
      roles,
      activeRole,
      teamIds,
      playerId,
      prefs: user.prefs,
    }
  }
}
