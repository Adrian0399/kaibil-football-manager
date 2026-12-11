import type { Server as HttpServer } from "node:http"
import { Injectable, type OnApplicationShutdown } from "@nestjs/common"
import { Server } from "socket.io"

/** Ruta del socket en la API. Detrás del proxy del front queda en /api/socket.io. */
export const REALTIME_PATH = "/socket.io"

/**
 * Avisos en tiempo real (Socket.IO) para marcador, eventos y tabla.
 *
 * Solo manda "algo cambió" con el id del partido, nunca datos: el navegador vuelve a pedirlos por REST,
 * así cada quien ve solo lo que sus permisos le dejan ver (ligas privadas, datos del árbitro).
 * Se emite después de confirmar la transacción para que el refetch ya encuentre el cambio.
 */
@Injectable()
export class RealtimeService implements OnApplicationShutdown {
  private io: Server | null = null

  attach(http: HttpServer, origin: string) {
    const allowed = new URL(origin).origin
    this.io = new Server(http, {
      path: REALTIME_PATH,
      serveClient: false,
      // El proxy de Next quita la barra final (/socket.io/ → /socket.io)
      addTrailingSlash: false,
      cors: { origin: allowed, credentials: true },
      // Igual que originCheck: un sitio ajeno no puede abrir el socket desde el navegador
      allowRequest: (req, cb) => cb(null, !req.headers.origin || req.headers.origin === allowed),
    })
  }

  /** Cambió un partido (eventos, reloj, cédula, estado): marcador, listas, tabla y estadísticas. */
  match(id: string) {
    this.io?.emit("match", { id })
  }

  async onApplicationShutdown() {
    await this.io?.close()
    this.io = null
  }
}
