import "reflect-metadata"
import cookie from "@fastify/cookie"
import multipart from "@fastify/multipart"
import { MAX_UPLOAD_BYTES } from "@kaibil/contracts"
import { NestFactory } from "@nestjs/core"
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify"
import type { Database } from "@kaibil/db"
import { AppModule } from "./app.module"
import type { Messenger } from "./auth/messenger"
import type { Storage } from "./files/storage"
import { originCheck, rateLimit } from "./common/security"
import { RealtimeService } from "./realtime/realtime.service"
import type { Env } from "./env"

/** Arma la aplicación. Lo usan main.ts y las pruebas (con su propia base y mensajería). */
export async function createApp(deps: { env: Env; db: Database; messenger: Messenger; storage: Storage }) {
  const adapter = new FastifyAdapter({ trustProxy: true, bodyLimit: 1_048_576 })
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.create(deps), adapter, { logger: deps.env.NODE_ENV === "test" ? false : ["log", "warn", "error"] })
  const fastify = app.getHttpAdapter().getInstance()
  await app.register(cookie)
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 6 } })
  originCheck(fastify, deps.env.WEB_ORIGIN)
  rateLimit(fastify, { prefix: ["/auth/login", "/auth/otp", "/auth/password", "/invites/", "/instance/setup", "/files"], max: deps.env.NODE_ENV === "test" ? 1000 : 10, windowMs: 60_000 })
  app.enableCors({ origin: deps.env.WEB_ORIGIN, credentials: true })
  app.enableShutdownHooks()
  app.get(RealtimeService).attach(app.getHttpServer(), deps.env.WEB_ORIGIN)
  await app.init()
  return app
}
