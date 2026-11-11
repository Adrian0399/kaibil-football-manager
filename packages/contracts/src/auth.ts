import { z } from "zod"
import { email, hexColor, isoDate, name, password, phone, short } from "./common"
import { ModuleId, PackageId, Role } from "./enums"

// ---------------------------------------------------------------- sesión

export const LoginPassword = z.object({
  /** Correo o teléfono */
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(128),
})

export const OtpRequest = z.object({ phone })
export const OtpVerify = z.object({ phone, code: z.string().regex(/^\d{6}$/, "Código de 6 dígitos") })

export const PasswordResetRequest = z.object({ identifier: z.string().trim().min(3).max(120) })
export const PasswordReset = z.object({ identifier: z.string().trim().min(3).max(120), code: z.string().regex(/^\d{6}$/), password })
export const PasswordChange = z.object({ current: z.string().min(1), password })

/** Lo que devuelve /auth/me. Los tokens viajan en cookies httpOnly, nunca en el cuerpo. */
export const SessionUser = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  photoUrl: z.string().nullable(),
  roles: z.array(Role),
  activeRole: Role,
  teamIds: z.array(z.uuid()),
  playerId: z.uuid().nullable(),
  prefs: z.object({ whatsapp: z.boolean(), email: z.boolean(), push: z.boolean() }),
})
export type SessionUser = z.infer<typeof SessionUser>

// ---------------------------------------------------------------- invitaciones y registro

export const CreateInvite = z
  .object({
    name: name(),
    contact: z.union([email, phone]),
    role: z.enum(["admin", "arbitro", "asistente", "dt", "delegado", "jugador"]),
    teamId: z.uuid().optional(),
    /** Para jugadores: dorsal y posición propuestos por el DT */
    number: z.number().int().min(0).max(99).optional(),
    position: z.enum(["POR", "DEF", "MED", "DEL"]).optional(),
  })
  .refine((v) => !["dt", "delegado", "jugador"].includes(v.role) || !!v.teamId, { message: "Elige el equipo", path: ["teamId"] })
  .refine((v) => v.role !== "jugador" || v.number !== undefined, { message: "Asigna un dorsal", path: ["number"] })

export const AcceptInvite = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,4}-\d{4,6}$/, "Código no válido"),
  name: name(),
  email,
  phone,
  password,
  birthDate: isoDate.optional(),
  /** Id del archivo ya subido (foto obligatoria para jugadores) */
  photoId: z.uuid().optional(),
  acceptPrivacy: z.literal(true, { error: "Acepta el aviso de privacidad" }),
})

// ---------------------------------------------------------------- instancia

export const InstanceBrand = z.object({
  name: name(3, 60),
  short,
  /** Color principal; las variantes oscura y de contraste se derivan */
  color: hexColor,
  logoId: z.uuid().nullable().optional(),
  city: z.string().trim().max(80).default(""),
  contactEmail: email.optional(),
  contactPhone: phone.optional(),
})

export const InstanceConfig = InstanceBrand.extend({
  timezone: z.string().default("America/Monterrey"),
  currency: z.string().length(3).default("MXN"),
  package: PackageId,
  modules: z.record(ModuleId, z.boolean()),
  fees: z.object({ inscripcion: z.number().int().min(0), arbitraje: z.number().int().min(0), roja: z.number().int().min(0), amarilla: z.number().int().min(0) }),
})

/** Primer arranque: solo funciona si la instancia aún no tiene administrador. */
export const Setup = z.object({
  brand: InstanceBrand,
  admin: z.object({ name: name(), email, phone, password }),
  venue: z.object({ name: name(), address: z.string().trim().min(5).max(200), fields: z.number().int().min(1).max(12), modality: z.enum(["5v5", "6v6", "7v7", "9v9", "11v11"]) }).optional(),
})
