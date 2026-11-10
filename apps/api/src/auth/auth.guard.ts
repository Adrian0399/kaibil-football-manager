import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { FastifyRequest } from "fastify"
import type { Role } from "@kaibil/contracts"
import { PUBLIC, ROLES } from "../common/auth-context"
import { forbidden, unauthorized } from "../common/errors"
import { AuthService } from "./auth.service"

export const ACCESS_COOKIE = "kf_at"
export const REFRESH_COOKIE = "kf_rt"

/** Guarda global: toda ruta requiere sesión salvo las marcadas con @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<FastifyRequest>()
    const targets = [ctx.getHandler(), ctx.getClass()]
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)
    const session = await this.auth.authenticate(req.cookies?.[ACCESS_COOKIE])
    if (session) req.auth = session
    if (isPublic) return true
    if (!session) throw unauthorized()
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets)
    if (roles?.length && !roles.includes(session.role)) throw forbidden()
    return true
  }
}
