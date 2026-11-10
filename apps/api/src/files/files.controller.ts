import { Controller, Get, Inject, Injectable, Param, Post, Query, Req, Res } from "@nestjs/common"
import type { FastifyReply, FastifyRequest } from "fastify"
import { and, eq, gt, isNull } from "drizzle-orm"
import sharp, { type OutputInfo } from "sharp"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { FILE_RULES, FilePurpose, MAX_UPLOAD_BYTES, type Role } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, type AuthContext } from "../common/auth-context"
import { AppError, badRequest, forbidden, notFound } from "../common/errors"
import { DB, STORAGE } from "../common/tokens"
import { parse } from "../common/validate"
import type { Storage } from "./storage"

/** Quién puede subir cada tipo de archivo. */
const UPLOADERS: Record<FilePurpose, Role[] | "todos"> = {
  sede: ["admin"],
  cancha: ["admin"],
  logo: ["admin"],
  escudo: ["admin", "dt"],
  foto_jugador: ["admin", "dt", "jugador"],
  foto_usuario: "todos",
  identificacion: "todos",
}

export type StoredFile = { id: string; url: string; width: number; height: number }

@Injectable()
export class FilesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: Storage,
  ) {}

  /**
   * Procesa y guarda una imagen. Se decide el formato por el contenido real, no por el nombre ni el tipo declarado.
   * Se gira según EXIF y se quitan los metadatos (ubicación GPS de la foto, modelo del teléfono).
   */
  async saveImage(input: Buffer, purpose: FilePurpose, uploadedBy: string | null): Promise<StoredFile> {
    const rules = FILE_RULES[purpose]
    let out: { data: Buffer; info: OutputInfo }
    try {
      out = await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: rules.maxSide, height: rules.maxSide, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true })
    } catch {
      throw badRequest("imagen_invalida", "El archivo no es una imagen válida. Usa JPG, PNG, WEBP o HEIC.")
    }
    const now = new Date()
    const key = `${purpose}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.webp`
    await this.storage.put(key, out.data, "image/webp")
    try {
      const [row] = await this.db
        .insert(s.files)
        .values({ key, purpose, public: rules.public, mime: "image/webp", bytes: out.info.size, width: out.info.width, height: out.info.height, uploadedBy })
        .returning({ id: s.files.id })
      return { id: row!.id, url: `/files/${row!.id}`, width: out.info.width, height: out.info.height }
    } catch (e) {
      await this.storage.delete(key)
      throw e
    }
  }

  /** Comprueba que un archivo exista y sea del tipo esperado antes de ligarlo a algo. */
  async assertFile(id: string, purpose: FilePurpose | FilePurpose[]) {
    const [f] = await this.db.select().from(s.files).where(eq(s.files.id, id))
    const ok = Array.isArray(purpose) ? purpose : [purpose]
    if (!f || !ok.includes(f.purpose as FilePurpose)) throw badRequest("archivo_invalido", "La imagen no es válida para este uso. Súbela de nuevo.")
    return f
  }

  async read(id: string, auth?: AuthContext) {
    const [f] = await this.db.select().from(s.files).where(eq(s.files.id, id))
    // Un privado responde 404 a quien no puede verlo: no revela que existe
    if (!f || (!f.public && auth?.role !== "admin" && auth?.userId !== f.uploadedBy)) throw notFound("ese archivo")
    const body = await this.storage.get(f.key)
    if (!body) throw notFound("ese archivo")
    return { file: f, body }
  }
}

async function readUpload(req: FastifyRequest) {
  if (!req.isMultipart()) throw badRequest("sin_archivo", "Envía la imagen como multipart/form-data")
  const part = await req.file()
  if (!part) throw badRequest("sin_archivo", "Falta la imagen")
  try {
    return await part.toBuffer()
  } catch (e) {
    if ((e as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") throw new AppError(413, "archivo_grande", `La imagen pesa más de ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`)
    throw e
  }
}

const CodeParam = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,4}-\d{4,6}$/)

@Controller()
export class FilesController {
  constructor(
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(DB) private readonly db: Database,
  ) {}

  @Post("files")
  async upload(@Auth() a: AuthContext, @Query("purpose") purpose: string, @Req() req: FastifyRequest) {
    const p = parse(FilePurpose, purpose)
    const allowed = UPLOADERS[p]
    if (allowed !== "todos" && !allowed.includes(a.role)) throw forbidden("No puedes subir este tipo de imagen")
    return this.files.saveImage(await readUpload(req), p, a.userId)
  }

  /** Foto del jugador antes de tener cuenta: solo con una invitación de jugador vigente. */
  @Public()
  @Post("invites/:code/photo")
  async invitePhoto(@Param("code") code: string, @Req() req: FastifyRequest) {
    const c = parse(CodeParam, code)
    const [inv] = await this.db
      .select({ code: s.invites.code })
      .from(s.invites)
      .where(and(eq(s.invites.code, c), eq(s.invites.role, "jugador"), isNull(s.invites.usedAt), gt(s.invites.expiresAt, new Date())))
    if (!inv) throw notFound("esa invitación")
    return this.files.saveImage(await readUpload(req), "foto_jugador", null)
  }

  @Public()
  @Get("files/:id")
  async get(@Param("id") id: string, @OptionalAuth() a: AuthContext | undefined, @Res() reply: FastifyReply) {
    const { file, body } = await this.files.read(parse(z.uuid(), id), a)
    reply
      .header("content-type", file.mime)
      .header("x-content-type-options", "nosniff")
      .header("cache-control", file.public ? "public, max-age=31536000, immutable" : "private, no-store")
      .send(body)
  }
}
