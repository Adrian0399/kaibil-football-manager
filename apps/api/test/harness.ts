import postgres from "postgres"
import type { NestFastifyApplication } from "@nestjs/platform-fastify"
import { createDb, type Database } from "@kaibil/db"
import { runMigrations } from "@kaibil/db/migrate"
import { createApp } from "../src/app"
import { DevMessenger } from "../src/auth/messenger"
import { FsStorage } from "../src/files/storage"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadEnv } from "../src/env"

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://kaibil:kaibil@localhost:5433/postgres"
export const WEB = "http://localhost:3000"

export type Harness = Awaited<ReturnType<typeof startHarness>>

/** Base desechable + app completa. Cada archivo de pruebas tiene la suya. */
export async function startHarness() {
  const name = `kaibil_api_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
  const url = ADMIN_URL.replace(/\/[^/]+$/, `/${name}`)
  const admin = postgres(ADMIN_URL, { max: 1 })
  await admin.unsafe(`create database ${name}`)
  await runMigrations(url)
  const db: Database = createDb(url)
  const messenger = new DevMessenger()
  const storageDir = await mkdtemp(join(tmpdir(), "kaibil-files-"))
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: url,
    JWT_SECRET: "x".repeat(40),
    OTP_SECRET: "y".repeat(40),
    WEB_ORIGIN: WEB,
    COOKIE_SECURE: "false",
    MIGRATE_ON_BOOT: "false",
  })
  const app: NestFastifyApplication = await createApp({ env, db, messenger, storage: new FsStorage(storageDir) })
  const fastify = app.getHttpAdapter().getInstance()

  const stop = async () => {
    await app.close()
    await db.$client.end()
    await admin.unsafe(`drop database if exists ${name} with (force)`)
    await admin.end()
    await rm(storageDir, { recursive: true, force: true })
  }
  return { app, db, messenger, fastify, stop, client: () => new Client(fastify) }
}

type Fastify = ReturnType<NestFastifyApplication["getHttpAdapter"]>["getInstance"] extends () => infer F ? F : never

type Cookie = { name: string; value: string; path?: string; maxAge?: number; expires?: Date; httpOnly?: boolean; sameSite?: string }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cuerpo JSON libre en pruebas
export type Res = { status: number; body: any; cookies: Cookie[] }

/** Cliente con su propio "navegador": guarda las cookies entre peticiones. */
export class Client {
  cookies = new Map<string, string>()
  constructor(private readonly fastify: Fastify) {}

  async req(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> {
    const res = await this.fastify.inject({
      method,
      url,
      headers: { origin: WEB, ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}), ...headers },
      ...(body !== undefined ? { payload: body as object } : {}),
    })
    for (const c of res.cookies) {
      if (!c.value || (c.maxAge !== undefined && c.maxAge <= 0) || (c.expires && new Date(c.expires) < new Date())) this.cookies.delete(c.name)
      else this.cookies.set(c.name, c.value)
    }
    const json = res.body ? (() => { try { return JSON.parse(res.body) } catch { return res.body } })() : undefined
    return { status: res.statusCode, body: json, cookies: res.cookies as Cookie[] }
  }
  /** Sube un archivo como multipart/form-data (campo "file"). */
  async upload(url: string, data: Buffer, filename = "foto.jpg", mime = "image/jpeg"): Promise<Res> {
    const boundary = `----kaibil${Date.now()}`
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ])
    return this.req("POST", url, payload, { "content-type": `multipart/form-data; boundary=${boundary}` })
  }

  /** Respuesta binaria (imágenes). */
  async raw(url: string) {
    return this.fastify.inject({ method: "GET", url, headers: this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {} })
  }

  get = (url: string): Promise<Res> => this.req("GET", url)
  post = (url: string, body?: unknown, headers?: Record<string, string>): Promise<Res> => this.req("POST", url, body ?? {}, headers)
  patch = (url: string, body?: unknown): Promise<Res> => this.req("PATCH", url, body ?? {})
  del = (url: string): Promise<Res> => this.req("DELETE", url)
}

/** Imagen JPEG real generada al vuelo, con datos EXIF para comprobar que se borran. */
export async function jpeg(width = 1200, height = 900) {
  const sharp = (await import("sharp")).default
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 30, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Make: "TelefonoPrueba", Model: "GPS-123" } })
    .toBuffer()
}

export const ADMIN = { name: "Adrián Olvera", email: "adrian@lastkt.mx", phone: "8180001450", password: "cancha-segura-2026" }

export async function setupInstance(h: Harness) {
  const c = h.client()
  const res = await c.post("/instance/setup", {
    brand: { name: "Las TKT", short: "LT", color: "#d7182a", city: "Monterrey" },
    admin: ADMIN,
    venue: { name: "Complejo Las TKT", address: "Av. Las Torres 1450, Monterrey", fields: 4, modality: "7v7" },
  })
  if (res.status !== 201) throw new Error(`setup falló: ${JSON.stringify(res.body)}`)
  return c
}
