import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from "@nestjs/common"
import type { FastifyReply } from "fastify"
import { ZodError } from "zod"

/** Error de negocio con código estable para el front. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message)
  }
}

export const badRequest = (code: string, message: string, fields?: Record<string, string>) => new AppError(400, code, message, fields)
export const unauthorized = (message = "Inicia sesión para continuar") => new AppError(401, "no_autenticado", message)
export const forbidden = (message = "No tienes permiso para esta acción") => new AppError(403, "sin_permiso", message)
export const notFound = (what: string) => new AppError(404, "no_encontrado", `No encontramos ${what}`)
export const conflict = (code: string, message: string) => new AppError(409, code, message)

/** Restricciones de la base que el usuario puede provocar, con mensaje entendible. */
const constraintMessages: Record<string, [string, string]> = {
  users_email_unique: ["correo_en_uso", "Ya hay una cuenta con ese correo"],
  users_phone_unique: ["telefono_en_uso", "Ya hay una cuenta con ese teléfono"],
  rosters_one_team_per_season: ["jugador_en_otro_equipo", "El jugador ya está inscrito en otro equipo de esta liga"],
  rosters_number_per_team: ["dorsal_en_uso", "Ese dorsal ya lo usa otro jugador del equipo"],
  team_staff_one_dt: ["equipo_con_dt", "El equipo ya tiene director técnico"],
  matches_field_slot_unique: ["cancha_ocupada", "La cancha ya tiene un partido a esa hora"],
  seasons_one_open_per_league: ["temporada_abierta", "La liga ya tiene una temporada abierta"],
  fields_venue_name_unique: ["cancha_repetida", "Ya hay una cancha con ese nombre en la sede"],
  field_blocks_field_date_unique: ["ya_bloqueada", "La cancha ya está bloqueada ese día"],
  season_teams_season_team_unique: ["ya_inscrito", "El equipo ya está inscrito en esta temporada"],
  seasons_league_name_unique: ["temporada_repetida", "La liga ya tiene una temporada con ese nombre"],
  leagues_name_unique: ["liga_repetida", "Ya hay una liga con ese nombre"],
  venues_name_unique: ["sede_repetida", "Ya hay una sede con ese nombre"],
}

type PgError = { code?: string; constraint_name?: string; constraint?: string }

/** Respuesta uniforme: { error: { code, message, fields? } } */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger("Error")

  catch(exception: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>()
    const send = (status: number, code: string, message: string, fields?: Record<string, string>) =>
      reply.status(status).send({ error: { code, message, ...(fields ? { fields } : {}) } })

    if (exception instanceof AppError) return send(exception.status, exception.code, exception.message, exception.fields)
    if (exception instanceof ZodError) {
      const fields: Record<string, string> = {}
      for (const i of exception.issues) fields[i.path.join(".") || "_"] ??= i.message
      return send(400, "datos_invalidos", "Revisa los datos marcados", fields)
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      return send(status, status === 404 ? "no_encontrado" : "http", exception.message)
    }
    const pg = ((exception as { cause?: PgError })?.cause ?? exception) as PgError
    if (pg?.code === "23505" || pg?.code === "23P01") {
      const name = pg.constraint_name ?? pg.constraint ?? ""
      const [code, message] = constraintMessages[name] ?? ["duplicado", "Ese registro ya existe"]
      return send(409, code, message)
    }
    if (pg?.code === "23503") return send(409, "en_uso", "El registro está relacionado con otros datos")
    this.logger.error(exception)
    return send(500, "error_interno", "Algo salió mal. Intenta de nuevo.")
  }
}
