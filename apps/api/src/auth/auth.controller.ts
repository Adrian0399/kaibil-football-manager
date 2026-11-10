import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from "@nestjs/common"
import type { FastifyReply, FastifyRequest } from "fastify"
import { z } from "zod"
import { LoginPassword, OtpRequest, OtpVerify, PasswordChange, PasswordReset, PasswordResetRequest, Role } from "@kaibil/contracts"
import { Auth, Public, type AuthContext } from "../common/auth-context"
import { parse } from "../common/validate"
import { ENV } from "../common/tokens"
import type { Env } from "../env"
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./auth.guard"
import { AuthService, type Meta, type Tokens } from "./auth.service"

export function meta(req: FastifyRequest): Meta {
  return { ip: req.ip, userAgent: req.headers["user-agent"] }
}

/** Cookies httpOnly: el JavaScript del navegador nunca ve los tokens. */
export function setSessionCookies(reply: FastifyReply, env: Env, t: Tokens) {
  const base = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "lax" as const }
  reply.setCookie(ACCESS_COOKIE, t.access, { ...base, path: "/", maxAge: t.accessMaxAge })
  reply.setCookie(REFRESH_COOKIE, t.refresh, { ...base, path: `${env.API_BASE_PATH}/auth`, maxAge: t.refreshMaxAge })
}

function clearSessionCookies(reply: FastifyReply, env: Env) {
  reply.clearCookie(ACCESS_COOKIE, { path: "/" })
  reply.clearCookie(REFRESH_COOKIE, { path: `${env.API_BASE_PATH}/auth` })
}

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const { identifier, password } = parse(LoginPassword, body)
    const t = await this.auth.login(identifier, password, meta(req))
    setSessionCookies(reply, this.env, t)
    return { ok: true }
  }

  @Public()
  @Post("otp")
  @HttpCode(204)
  async otp(@Body() body: unknown) {
    await this.auth.requestLoginCode(parse(OtpRequest, body).phone)
  }

  @Public()
  @Post("otp/verify")
  @HttpCode(200)
  async otpVerify(@Body() body: unknown, @Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const { phone, code } = parse(OtpVerify, body)
    setSessionCookies(reply, this.env, await this.auth.loginWithCode(phone, code, meta(req)))
    return { ok: true }
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    try {
      setSessionCookies(reply, this.env, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], meta(req)))
    } catch (e) {
      clearSessionCookies(reply, this.env)
      throw e
    }
    return { ok: true }
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Auth() a: AuthContext, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.auth.logout(a.sessionId)
    clearSessionCookies(reply, this.env)
  }

  @Get("me")
  me(@Auth() a: AuthContext) {
    return this.auth.sessionUser(a.userId, a.role)
  }

  /** Cambiar el rol con el que se trabaja (ROADMAP 3.3: una persona, varios roles). */
  @Post("role")
  @HttpCode(200)
  async role(@Auth() a: AuthContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const { role } = parse(z.object({ role: Role }), body)
    setSessionCookies(reply, this.env, await this.auth.switchRole(a.sessionId, a.userId, role))
    return this.auth.sessionUser(a.userId, role)
  }

  @Public()
  @Post("password/forgot")
  @HttpCode(204)
  async forgot(@Body() body: unknown) {
    await this.auth.requestReset(parse(PasswordResetRequest, body).identifier)
  }

  @Public()
  @Post("password/reset")
  @HttpCode(204)
  async reset(@Body() body: unknown) {
    const { identifier, code, password } = parse(PasswordReset, body)
    await this.auth.resetPassword(identifier, code, password)
  }

  @Post("password/change")
  @HttpCode(204)
  async change(@Auth() a: AuthContext, @Body() body: unknown) {
    const { current, password } = parse(PasswordChange, body)
    await this.auth.changePassword(a.userId, a.sessionId, current, password)
  }
}
