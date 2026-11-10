import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto"
import { hash, verify } from "@node-rs/argon2"

// Argon2id con parámetros recomendados por OWASP (19 MiB, 2 iteraciones).
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }

export const hashPassword = (password: string) => hash(password, ARGON)

export async function verifyPassword(stored: string, password: string) {
  try {
    return await verify(stored, password)
  } catch {
    return false
  }
}

/** Hash válido de una contraseña que nadie conoce: igualar el tiempo cuando el usuario no existe. */
let dummy: string | undefined
export async function burnPasswordCheck(password: string) {
  dummy ??= await hashPassword(randomBytes(16).toString("hex"))
  await verifyPassword(dummy, password)
}

export const randomToken = () => randomBytes(32).toString("base64url")
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex")
export const otpCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0")
export const hmac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("hex")

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
