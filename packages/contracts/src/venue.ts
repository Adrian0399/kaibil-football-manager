import { z } from "zod"
import { isoDate, name, phone } from "./common"
import { Modality, Surface, VenueService } from "./enums"

/** Para qué se sube un archivo: define tamaño final y si es público. */
export const FilePurpose = z.enum(["foto_jugador", "foto_usuario", "escudo", "logo", "sede", "cancha", "identificacion"])
export type FilePurpose = z.infer<typeof FilePurpose>

/** Lado mayor en píxeles tras procesar. La identificación nunca es pública. */
export const FILE_RULES: Record<FilePurpose, { maxSide: number; public: boolean }> = {
  foto_jugador: { maxSide: 800, public: true },
  foto_usuario: { maxSide: 512, public: true },
  escudo: { maxSide: 512, public: true },
  logo: { maxSide: 512, public: true },
  sede: { maxSide: 1920, public: true },
  cancha: { maxSide: 1920, public: true },
  identificacion: { maxSide: 1600, public: false },
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"] as const

export const VenueInput = z.object({
  name: name(3, 80),
  address: z.string().trim().min(5).max(200),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  phone: phone.nullable().optional(),
  hours: z.string().trim().max(120).default(""),
  services: z.array(VenueService).max(10).default([]),
  active: z.boolean().default(true),
})
export const VenuePatch = VenueInput.partial()

export const FieldInput = z.object({
  name: name(1, 40),
  surface: Surface,
  modalities: z.array(Modality).min(1, "Elige al menos una modalidad"),
  lights: z.boolean().default(false),
  roofed: z.boolean().default(false),
  lengthM: z.number().int().min(10).max(130).nullable().optional(),
  widthM: z.number().int().min(5).max(100).nullable().optional(),
  active: z.boolean().default(true),
})
export const FieldPatch = FieldInput.partial()

export const BlockInput = z.object({
  date: isoDate,
  reason: z.string().trim().min(3, "Escribe el motivo").max(120),
})

/** Orden de la galería: ids de archivo en el orden deseado. */
export const PhotoOrder = z.object({ fileIds: z.array(z.uuid()).max(20) })
export const AttachPhoto = z.object({ fileId: z.uuid() })
