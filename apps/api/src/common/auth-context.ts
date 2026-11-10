import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common"
import type { FastifyRequest } from "fastify"
import type { Role } from "@kaibil/contracts"

export type AuthContext = { userId: string; role: Role; sessionId: string; name: string }

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext
  }
}

export const PUBLIC = "kf:public"
export const ROLES = "kf:roles"

/** La ruta no requiere sesión. */
export const Public = () => SetMetadata(PUBLIC, true)
/** La ruta requiere uno de estos roles activos (el rol con el que se entró). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles)

/** Sesión de la petición. Solo en rutas protegidas. */
export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => ctx.switchToHttp().getRequest<FastifyRequest>().auth!)

/** Sesión opcional, para rutas públicas que muestran más a quien entró. */
export const OptionalAuth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext | undefined => ctx.switchToHttp().getRequest<FastifyRequest>().auth)
