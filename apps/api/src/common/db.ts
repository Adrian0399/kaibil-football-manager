import type { Database } from "@kaibil/db"

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0]
/** Base o transacción: los servicios aceptan cualquiera de las dos. */
export type Executor = Database | Tx
