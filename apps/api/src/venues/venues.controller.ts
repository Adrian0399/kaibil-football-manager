import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Param, Patch, Post, Put, Query } from "@nestjs/common"
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm"
import { z } from "zod"
import { schema as s, type Database } from "@kaibil/db"
import { AttachPhoto, BlockInput, FieldInput, FieldPatch, isoDate, PhotoOrder, VenueInput, VenuePatch } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { badRequest, conflict, notFound } from "../common/errors"
import type { Executor } from "../common/db"
import { DB } from "../common/tokens"
import { parse } from "../common/validate"
import { AuditService } from "../audit/audit.service"
import { FilesService } from "../files/files.controller"

const Id = z.uuid()
const mapsUrl = (v: { lat: number | null; lng: number | null; address: string }) =>
  v.lat !== null && v.lng !== null ? `https://www.google.com/maps/search/?api=1&query=${v.lat},${v.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.address)}`

@Injectable()
export class VenuesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /** Fotos por dueño (sede o cancha), en orden de galería. */
  private async photos(db: Executor, owner: "venue" | "field", ids: string[]) {
    const map = new Map<string, string[]>()
    if (!ids.length) return map
    const rows =
      owner === "venue"
        ? await db.select({ owner: s.venuePhotos.venueId, fileId: s.venuePhotos.fileId }).from(s.venuePhotos).where(inArray(s.venuePhotos.venueId, ids)).orderBy(asc(s.venuePhotos.position))
        : await db.select({ owner: s.fieldPhotos.fieldId, fileId: s.fieldPhotos.fileId }).from(s.fieldPhotos).where(inArray(s.fieldPhotos.fieldId, ids)).orderBy(asc(s.fieldPhotos.position))
    for (const r of rows) map.set(r.owner, [...(map.get(r.owner) ?? []), `/files/${r.fileId}`])
    return map
  }

  /** Sedes con canchas y fotos. Lo inactivo solo lo ve el administrador. */
  async list(includeInactive: boolean) {
    const venues = await this.db
      .select()
      .from(s.venues)
      .where(includeInactive ? undefined : eq(s.venues.active, true))
      .orderBy(asc(s.venues.name))
    const ids = venues.map((v) => v.id)
    const fields = ids.length
      ? await this.db
          .select()
          .from(s.fields)
          .where(and(inArray(s.fields.venueId, ids), includeInactive ? undefined : eq(s.fields.active, true)))
          .orderBy(asc(s.fields.name))
      : []
    const vp = await this.photos(this.db, "venue", ids)
    const fp = await this.photos(
      this.db,
      "field",
      fields.map((f) => f.id),
    )
    return venues.map((v) => ({
      ...v,
      mapsUrl: mapsUrl(v),
      photos: vp.get(v.id) ?? [],
      fields: fields.filter((f) => f.venueId === v.id).map((f) => ({ ...f, photos: fp.get(f.id) ?? [] })),
    }))
  }

  async get(id: string, includeInactive: boolean) {
    const v = (await this.list(includeInactive)).find((x) => x.id === id)
    if (!v) throw notFound("esa sede")
    return v
  }

  async create(actor: AuthContext, input: z.infer<typeof VenueInput>) {
    return this.db.transaction(async (tx) => {
      const [v] = await tx.insert(s.venues).values(input).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "venue", entityId: v!.id, action: "alta_sede", after: v })
      return v!
    })
  }

  async update(actor: AuthContext, id: string, input: z.infer<typeof VenuePatch>) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(s.venues).where(eq(s.venues.id, id)).for("update")
      if (!before) throw notFound("esa sede")
      const [after] = await tx.update(s.venues).set(input).where(eq(s.venues.id, id)).returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "venue", entityId: id, action: "edito_sede", before, after })
      return after!
    })
  }

  /** Una cancha solo admite modalidades que no rompan partidos ya programados en ella. */
  async addField(actor: AuthContext, venueId: string, input: z.infer<typeof FieldInput>) {
    return this.db.transaction(async (tx) => {
      const [v] = await tx.select({ id: s.venues.id }).from(s.venues).where(eq(s.venues.id, venueId))
      if (!v) throw notFound("esa sede")
      const [f] = await tx
        .insert(s.fields)
        .values({ ...input, venueId })
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "field", entityId: f!.id, action: "alta_cancha", after: f })
      return f!
    })
  }

  async updateField(actor: AuthContext, id: string, input: z.infer<typeof FieldPatch>) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(s.fields).where(eq(s.fields.id, id)).for("update")
      if (!before) throw notFound("esa cancha")
      if (input.active === false) {
        const upcoming = await this.upcomingMatches(tx, [id])
        if (upcoming.length) throw conflict("cancha_con_partidos", `La cancha tiene ${upcoming.length} partidos por jugar. Reprográmalos antes de desactivarla.`)
      }
      const [after] = await tx
        .update(s.fields)
        .set(input)
        .where(eq(s.fields.id, id))
        .returning()
      await this.audit.log(tx, { userId: actor.userId, entity: "field", entityId: id, action: "edito_cancha", before, after })
      return after!
    })
  }

  /** Borrar solo si nunca se usó; si tiene historial, se desactiva. */
  async deleteField(actor: AuthContext, id: string) {
    await this.db.transaction(async (tx) => {
      const [f] = await tx.select().from(s.fields).where(eq(s.fields.id, id)).for("update")
      if (!f) throw notFound("esa cancha")
      const used = await tx.$count(s.matches, eq(s.matches.fieldId, id))
      const scheduled = await tx.$count(s.seasonDayFields, eq(s.seasonDayFields.fieldId, id))
      if (used || scheduled) throw conflict("cancha_con_historial", "La cancha tiene partidos o horarios. Desactívala en lugar de borrarla.")
      await tx.delete(s.fields).where(eq(s.fields.id, id))
      await this.audit.log(tx, { userId: actor.userId, entity: "field", entityId: id, action: "borro_cancha", before: f })
    })
  }

  private upcomingMatches(db: Executor, fieldIds: string[], date?: string) {
    return db
      .select({ id: s.matches.id, startsAt: s.matches.startsAt, fieldId: s.matches.fieldId })
      .from(s.matches)
      .innerJoin(s.instanceConfig, sql`true`)
      .where(
        and(
          inArray(s.matches.fieldId, fieldIds),
          inArray(s.matches.status, ["programado", "reprogramado"]),
          date ? sql`(${s.matches.startsAt} at time zone ${s.instanceConfig.timezone})::date = ${date}::date` : gte(s.matches.startsAt, new Date()),
        ),
      )
  }

  /** ROADMAP 4.2: bloqueo de un día. Devuelve los partidos afectados para reprogramarlos. */
  async addBlock(actor: AuthContext, fieldId: string, input: z.infer<typeof BlockInput>) {
    return this.db.transaction(async (tx) => {
      const [f] = await tx.select({ id: s.fields.id }).from(s.fields).where(eq(s.fields.id, fieldId))
      if (!f) throw notFound("esa cancha")
      const [block] = await tx
        .insert(s.fieldBlocks)
        .values({ fieldId, ...input, createdBy: actor.userId })
        .returning()
      const affected = await this.upcomingMatches(tx, [fieldId], input.date)
      await this.audit.log(tx, { userId: actor.userId, entity: "field", entityId: fieldId, action: "bloqueo_cancha", after: block, reason: input.reason })
      return { ...block!, affectedMatchIds: affected.map((m) => m.id) }
    })
  }

  async removeBlock(actor: AuthContext, id: string) {
    await this.db.transaction(async (tx) => {
      const [b] = await tx.delete(s.fieldBlocks).where(eq(s.fieldBlocks.id, id)).returning()
      if (!b) throw notFound("ese bloqueo")
      await this.audit.log(tx, { userId: actor.userId, entity: "field", entityId: b.fieldId, action: "quito_bloqueo", before: b })
    })
  }

  blocks(venueId: string, from: string, to: string) {
    return this.db
      .select({ id: s.fieldBlocks.id, fieldId: s.fieldBlocks.fieldId, field: s.fields.name, date: s.fieldBlocks.date, reason: s.fieldBlocks.reason })
      .from(s.fieldBlocks)
      .innerJoin(s.fields, eq(s.fields.id, s.fieldBlocks.fieldId))
      .where(and(eq(s.fields.venueId, venueId), gte(s.fieldBlocks.date, from), lte(s.fieldBlocks.date, to)))
      .orderBy(asc(s.fieldBlocks.date), asc(s.fields.name))
  }

  /** ROADMAP 4.2: qué liga usa qué cancha y a qué hora un día (hora local de la instancia). */
  async occupancy(venueId: string, date: string) {
    const fields = await this.db
      .select({ id: s.fields.id, name: s.fields.name })
      .from(s.fields)
      .where(and(eq(s.fields.venueId, venueId), eq(s.fields.active, true)))
      .orderBy(asc(s.fields.name))
    if (!fields.length) return { date, fields: [], matches: [], blocks: [] }
    const matches = await this.db
      .select({
        id: s.matches.id,
        fieldId: s.matches.fieldId,
        time: sql<string>`to_char(${s.matches.startsAt} at time zone ${s.instanceConfig.timezone}, 'HH24:MI')`,
        status: s.matches.status,
        leagueId: s.leagues.id,
        league: s.leagues.name,
      })
      .from(s.matches)
      .innerJoin(s.instanceConfig, sql`true`)
      .innerJoin(s.seasons, eq(s.seasons.id, s.matches.seasonId))
      .innerJoin(s.leagues, eq(s.leagues.id, s.seasons.leagueId))
      .where(
        and(
          inArray(
            s.matches.fieldId,
            fields.map((f) => f.id),
          ),
          sql`(${s.matches.startsAt} at time zone ${s.instanceConfig.timezone})::date = ${date}::date`,
          sql`${s.matches.status} not in ('cancelado', 'suspendido')`,
        ),
      )
      .orderBy(asc(s.matches.startsAt))
    return { date, fields, matches, blocks: await this.blocks(venueId, date, date) }
  }

  // ---------------------------------------------------------------- fotos

  async attachPhoto(actor: AuthContext, owner: "venue" | "field", ownerId: string, fileId: string) {
    await this.files.assertFile(fileId, owner === "venue" ? "sede" : "cancha")
    await this.db.transaction(async (tx) => {
      if (owner === "venue") {
        const [v] = await tx.select({ id: s.venues.id }).from(s.venues).where(eq(s.venues.id, ownerId))
        if (!v) throw notFound("esa sede")
        const n = await tx.$count(s.venuePhotos, eq(s.venuePhotos.venueId, ownerId))
        if (n >= 20) throw badRequest("muchas_fotos", "Máximo 20 fotos por sede")
        await tx.insert(s.venuePhotos).values({ venueId: ownerId, fileId, position: n }).onConflictDoNothing()
      } else {
        const [f] = await tx.select({ id: s.fields.id }).from(s.fields).where(eq(s.fields.id, ownerId))
        if (!f) throw notFound("esa cancha")
        const n = await tx.$count(s.fieldPhotos, eq(s.fieldPhotos.fieldId, ownerId))
        if (n >= 20) throw badRequest("muchas_fotos", "Máximo 20 fotos por cancha")
        await tx.insert(s.fieldPhotos).values({ fieldId: ownerId, fileId, position: n }).onConflictDoNothing()
      }
      await this.audit.log(tx, { userId: actor.userId, entity: owner, entityId: ownerId, action: "agrego_foto", after: { fileId } })
    })
  }

  async detachPhoto(actor: AuthContext, owner: "venue" | "field", ownerId: string, fileId: string) {
    await this.db.transaction(async (tx) => {
      const deleted =
        owner === "venue"
          ? await tx
              .delete(s.venuePhotos)
              .where(and(eq(s.venuePhotos.venueId, ownerId), eq(s.venuePhotos.fileId, fileId)))
              .returning()
          : await tx
              .delete(s.fieldPhotos)
              .where(and(eq(s.fieldPhotos.fieldId, ownerId), eq(s.fieldPhotos.fileId, fileId)))
              .returning()
      if (!deleted.length) throw notFound("esa foto")
      await this.audit.log(tx, { userId: actor.userId, entity: owner, entityId: ownerId, action: "quito_foto", before: { fileId } })
    })
  }

  /** Reordena la galería: la primera es la portada. */
  async orderPhotos(owner: "venue" | "field", ownerId: string, fileIds: string[]) {
    await this.db.transaction(async (tx) => {
      const table = owner === "venue" ? s.venuePhotos : s.fieldPhotos
      const col = owner === "venue" ? s.venuePhotos.venueId : s.fieldPhotos.fieldId
      const current = (await tx.select({ fileId: table.fileId }).from(table).where(eq(col, ownerId))).map((r) => r.fileId)
      if (current.length !== fileIds.length || !current.every((id) => fileIds.includes(id))) throw badRequest("orden_invalido", "La lista debe incluir todas las fotos actuales")
      for (const [i, fileId] of fileIds.entries()) {
        await tx
          .update(table)
          .set({ position: i })
          .where(and(eq(col, ownerId), eq(table.fileId, fileId)))
      }
    })
  }
}

const Range = z.object({ from: isoDate, to: isoDate }).refine((r) => r.from <= r.to, { message: "Rango inválido", path: ["to"] })

@Controller()
export class VenuesController {
  constructor(@Inject(VenuesService) private readonly venues: VenuesService) {}

  @Public()
  @Get("venues")
  list(@OptionalAuth() a?: AuthContext) {
    return this.venues.list(a?.role === "admin")
  }

  @Public()
  @Get("venues/:id")
  get(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.venues.get(parse(Id, id), a?.role === "admin")
  }

  @Public()
  @Get("venues/:id/occupancy")
  occupancy(@Param("id") id: string, @Query("date") date: string) {
    return this.venues.occupancy(parse(Id, id), parse(isoDate, date))
  }

  @Public()
  @Get("venues/:id/blocks")
  blocks(@Param("id") id: string, @Query() q: unknown) {
    const r = parse(Range, q)
    return this.venues.blocks(parse(Id, id), r.from, r.to)
  }

  @Roles("admin")
  @Post("venues")
  create(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.venues.create(a, parse(VenueInput, body))
  }

  @Roles("admin")
  @Patch("venues/:id")
  update(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.update(a, parse(Id, id), parse(VenuePatch, body))
  }

  @Roles("admin")
  @Post("venues/:id/fields")
  addField(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.addField(a, parse(Id, id), parse(FieldInput, body))
  }

  @Roles("admin")
  @Patch("fields/:id")
  updateField(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.updateField(a, parse(Id, id), parse(FieldPatch, body))
  }

  @Roles("admin")
  @Delete("fields/:id")
  @HttpCode(204)
  deleteField(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.venues.deleteField(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("fields/:id/blocks")
  addBlock(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.addBlock(a, parse(Id, id), parse(BlockInput, body))
  }

  @Roles("admin")
  @Delete("blocks/:id")
  @HttpCode(204)
  removeBlock(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.venues.removeBlock(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("venues/:id/photos")
  @HttpCode(204)
  attachVenuePhoto(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.attachPhoto(a, "venue", parse(Id, id), parse(AttachPhoto, body).fileId)
  }

  @Roles("admin")
  @Delete("venues/:id/photos/:fileId")
  @HttpCode(204)
  detachVenuePhoto(@Auth() a: AuthContext, @Param("id") id: string, @Param("fileId") fileId: string) {
    return this.venues.detachPhoto(a, "venue", parse(Id, id), parse(Id, fileId))
  }

  @Roles("admin")
  @Put("venues/:id/photos")
  @HttpCode(204)
  orderVenuePhotos(@Param("id") id: string, @Body() body: unknown) {
    return this.venues.orderPhotos("venue", parse(Id, id), parse(PhotoOrder, body).fileIds)
  }

  @Roles("admin")
  @Post("fields/:id/photos")
  @HttpCode(204)
  attachFieldPhoto(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.venues.attachPhoto(a, "field", parse(Id, id), parse(AttachPhoto, body).fileId)
  }

  @Roles("admin")
  @Delete("fields/:id/photos/:fileId")
  @HttpCode(204)
  detachFieldPhoto(@Auth() a: AuthContext, @Param("id") id: string, @Param("fileId") fileId: string) {
    return this.venues.detachPhoto(a, "field", parse(Id, id), parse(Id, fileId))
  }

  @Roles("admin")
  @Put("fields/:id/photos")
  @HttpCode(204)
  orderFieldPhotos(@Param("id") id: string, @Body() body: unknown) {
    return this.venues.orderPhotos("field", parse(Id, id), parse(PhotoOrder, body).fileIds)
  }
}
