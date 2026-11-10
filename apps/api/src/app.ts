import "reflect-metadata"
import cookie from "@fastify/cookie"
import { NestFactory } from "@nestjs/core"
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify"
import type { Database } from "@kaibil/db"
import { AppModule } from "./app.module"
import type { Messenger } from "./auth/messenger"
import { originCheck, rateLimit } from "./common/security"
import type { Env } from "./env"

/** Arma la aplicación. Lo usan main.ts y las pruebas (con su propia base y mensajería). */
export async function createApp(deps: { env: Env; db: Database; messenger: Messenger }) {
  const adapter = new FastifyAdapter({ trustProxy: true, bodyLimit: 1_048_576 })
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.create(deps), adapter, { logger: deps.env.NODE_ENV === "test" ? false : ["log", "warn", "error"] })
  const fastify = app.getHttpAdapter().getInstance()
  await app.register(cookie)
  originCheck(fastify, deps.env.WEB_ORIGIN)
  rateLimit(fastify, { prefix: ["/auth/login", "/auth/otp", "/auth/password", "/invites/", "/instance/setup"], max: deps.env.NODE_ENV === "test" ? 1000 : 10, windowMs: 60_000 })
  app.enableCors({ origin: deps.env.WEB_ORIGIN, credentials: true })
  app.enableShutdownHooks()
  await app.init()
  return app
}
