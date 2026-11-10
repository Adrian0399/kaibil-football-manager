import type { z } from "zod"

/** Valida con un esquema de @kaibil/contracts. Si falla, ErrorFilter responde 400 con los campos. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  return schema.parse(value)
}
