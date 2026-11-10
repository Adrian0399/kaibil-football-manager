import { z } from "zod"

/** Roles de instancia. DT y jugador también se asignan por contexto (equipo / plantel). */
export const Role = z.enum(["admin", "arbitro", "asistente", "dt", "delegado", "jugador", "soporte"])
export type Role = z.infer<typeof Role>

export const Modality = z.enum(["5v5", "6v6", "7v7", "9v9", "11v11"])
export type Modality = z.infer<typeof Modality>

export const Surface = z.enum(["sintetico", "natural", "cemento", "duela"])
export type Surface = z.infer<typeof Surface>

export const VenueService = z.enum(["estacionamiento", "vestidores", "baños", "iluminacion", "cafeteria"])
export type VenueService = z.infer<typeof VenueService>

export const Category = z.enum(["varonil", "femenil", "mixto", "veteranos", "infantil", "juvenil", "libre"])
export type Category = z.infer<typeof Category>

export const SeasonStatus = z.enum(["borrador", "inscripciones", "calendario_borrador", "en_curso", "liguilla", "cerrada"])
export type SeasonStatus = z.infer<typeof SeasonStatus>

/** ROADMAP 4.7: estados del partido. */
export const MatchStatus = z.enum(["programado", "reprogramado", "en_vivo", "medio_tiempo", "finalizado", "validado", "suspendido", "cancelado", "forfeit"])
export type MatchStatus = z.infer<typeof MatchStatus>

export const MatchPeriod = z.enum(["previo", "1T", "MT", "2T", "TE", "penales", "fin"])
export type MatchPeriod = z.infer<typeof MatchPeriod>

export const Phase = z.enum(["regular", "octavos", "cuartos", "semi", "tercer_lugar", "final"])
export type Phase = z.infer<typeof Phase>

/** La tarjeta azul solo se acepta si la temporada la activa. */
export const EventType = z.enum(["gol", "autogol", "penal", "amarilla", "roja", "azul", "cambio", "mvp"])
export type EventType = z.infer<typeof EventType>

export const PlayerStatus = z.enum(["pendiente", "activo", "suspendido", "lesionado", "baja"])
export type PlayerStatus = z.infer<typeof PlayerStatus>

export const Position = z.enum(["POR", "DEF", "MED", "DEL"])
export type Position = z.infer<typeof Position>
export const Foot = z.enum(["derecha", "izquierda", "ambas"])
export type Foot = z.infer<typeof Foot>

export const SanctionKind = z.enum(["roja", "doble_amarilla", "amarillas", "manual"])
export type SanctionKind = z.infer<typeof SanctionKind>

export const PaymentStatus = z.enum(["pendiente", "pagado", "vencido", "cancelado"])
export type PaymentStatus = z.infer<typeof PaymentStatus>
export const PaymentMethod = z.enum(["efectivo", "transferencia", "tarjeta", "en_linea"])
export type PaymentMethod = z.infer<typeof PaymentMethod>
export const PaymentConcept = z.enum(["inscripcion", "arbitraje", "multa", "otro"])
export type PaymentConcept = z.infer<typeof PaymentConcept>

export const PackageId = z.enum(["basico", "pro", "premium"])
export type PackageId = z.infer<typeof PackageId>
export const ModuleId = z.enum(["envivo", "liguilla", "estadisticas", "pagos"])
export type ModuleId = z.infer<typeof ModuleId>
