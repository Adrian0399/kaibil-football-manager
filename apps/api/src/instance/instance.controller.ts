import { Body, Controller, Get, HttpCode, Inject, Injectable, Patch, Post, Req, Res } from "@nestjs/common"
import type { FastifyReply, FastifyRequest } from "fastify"
import { eq, sql } from "drizzle-orm"
import { schema as s, type Database } from "@kaibil/db"
import { InstanceConfig, Setup } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { conflict } from "../common/errors"
import { DB, ENV } from "../common/tokens"
import { parse } from "../common/validate"
import type { Env } from "../env"
import { AuditService } from "../audit/audit.service"
import { meta, setSessionCookies } from "../auth/auth.controller"
import { AuthService } from "../auth/auth.service"
import { hashPassword } from "../auth/crypto"

const DEFAULT_MODULES = { envivo: true, liguilla: true, estadisticas: true, pagos: false }
/** Centavos */
const DEFAULT_FEES = { inscripcion: 180_000, arbitraje: 25_000, roja: 20_000, amarilla: 0 }
/** Candado para que dos personas no configuren la instancia al mismo tiempo */
const SETUP_LOCK = 7_310_001

@Injectable()
export class InstanceService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async get() {
    const [c] = await this.db.select().from(s.instanceConfig).limit(1)
    return c
  }

  /** Primer arranque: crea la configuración, el primer administrador y, opcionalmente, la primera sede. */
  async setup(input: ReturnType<typeof Setup.parse>, m: { ip?: string; userAgent?: string }) {
    const passwordHash = await hashPassword(input.admin.password)
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${SETUP_LOCK})`)
      const [existing] = await tx.select({ id: s.instanceConfig.id }).from(s.instanceConfig).limit(1)
      if (existing) throw conflict("instancia_configurada", "La instancia ya está configurada")
      const { logoId, ...brand } = input.brand
      await tx.insert(s.instanceConfig).values({ ...brand, logoFileId: logoId ?? null, modules: DEFAULT_MODULES, fees: DEFAULT_FEES, package: "pro" })
      const [admin] = await tx
        .insert(s.users)
        .values({ name: input.admin.name, email: input.admin.email, phone: input.admin.phone, passwordHash })
        .returning({ id: s.users.id })
      await tx.insert(s.userRoles).values({ userId: admin!.id, role: "admin" })
      if (input.venue) {
        const [venue] = await tx.insert(s.venues).values({ name: input.venue.name, address: input.venue.address }).returning({ id: s.venues.id })
        await tx.insert(s.fields).values(
          Array.from({ length: input.venue.fields }, (_, i) => ({ venueId: venue!.id, name: `Cancha ${i + 1}`, surface: "sintetico" as const, modalities: [input.venue!.modality] })),
        )
      }
      await this.audit.log(tx, { userId: admin!.id, entity: "instance", entityId: "1", action: "configuro_instancia", after: input.brand })
      return this.auth.openSession(admin!.id, m, "admin", tx)
    })
  }

  async update(userId: string, input: ReturnType<typeof InstanceConfig.parse>) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(s.instanceConfig).for("update")
      const { logoId, ...rest } = input
      const [after] = await tx
        .update(s.instanceConfig)
        .set({ ...rest, logoFileId: logoId ?? null })
        .where(eq(s.instanceConfig.id, 1))
        .returning()
      await this.audit.log(tx, { userId, entity: "instance", entityId: "1", action: "actualizo_configuracion", before, after })
      return after!
    })
  }
}

@Controller("instance")
export class InstanceController {
  constructor(
    @Inject(InstanceService) private readonly instance: InstanceService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Público: marca, contacto y módulos activos. Las cuotas solo las ve el administrador. */
  @Public()
  @Get()
  async get(@OptionalAuth() a?: AuthContext) {
    const c = await this.instance.get()
    if (!c) return { setupDone: false }
    const { fees, updatedAt: _u, id: _i, ...pub } = c
    return { setupDone: true, ...pub, ...(a?.role === "admin" ? { fees } : {}) }
  }

  @Public()
  @Post("setup")
  @HttpCode(201)
  async setup(@Body() body: unknown, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const tokens = await this.instance.setup(parse(Setup, body), meta(req))
    setSessionCookies(reply, this.env, tokens)
    return { ok: true }
  }

  @Roles("admin")
  @Patch()
  update(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.instance.update(a.userId, parse(InstanceConfig, body))
  }
}
