import { z } from "zod"

/** Identificadores: UUID v7 generados por la base de datos. */
export const id = z.uuid()

/** Fecha local de la instancia, "YYYY-MM-DD". */
export const isoDate = z.iso.date()

/** Hora local de la instancia, "HH:MM" (24 h). */
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora en formato HH:MM")

/** Teléfono mexicano: 10 dígitos (se ignoran espacios, guiones y +52). */
export const phone = z
  .string()
  .transform((s) => s.replace(/[\s\-()]/g, "").replace(/^\+?52/, ""))
  .pipe(z.string().regex(/^\d{10}$/, "El teléfono debe tener 10 dígitos"))

export const email = z.email("Correo no válido").transform((s) => s.trim().toLowerCase())

export const password = z.string().min(8, "Mínimo 8 caracteres").max(128)

/** Nombre de persona, equipo, liga o sede. */
export const name = (min = 3, max = 80) => z.string().trim().min(min, `Mínimo ${min} letras`).max(max)

/** Dinero en centavos (enteros) para evitar errores de redondeo. */
export const cents = z.number().int().nonnegative()

/** Color hexadecimal "#rrggbb". */
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/** Siglas de equipo o instancia (1 a 4 letras o números, mayúsculas). */
export const short = z
  .string()
  .trim()
  .min(1)
  .max(4)
  .transform((s) => s.toUpperCase())

/** Paginación por cursor. */
export const page = z.object({ cursor: z.string().optional(), limit: z.number().int().min(1).max(100).default(25) })
export type Page<T> = { items: T[]; nextCursor: string | null }
