import { Logger } from "@nestjs/common"

export type Recipient = { phone?: string; email?: string; name?: string }

/**
 * Canal para códigos y avisos. En producción: WhatsApp Business y correo (Fase 4).
 * Mientras tanto, la instancia usa DevMessenger, que escribe en el log.
 */
export interface Messenger {
  send(to: Recipient, text: string): Promise<void>
}

export class DevMessenger implements Messenger {
  private readonly logger = new Logger("Messenger")
  /** Últimos mensajes enviados (para pruebas y para la demo). */
  readonly outbox: { to: Recipient; text: string; at: Date }[] = []

  async send(to: Recipient, text: string) {
    this.outbox.push({ to, text, at: new Date() })
    if (this.outbox.length > 200) this.outbox.shift()
    this.logger.log(`→ ${to.phone ?? to.email}: ${text}`)
  }

  /** Último código de 6 dígitos enviado a este destino. */
  lastCode(to: string) {
    const msg = [...this.outbox].reverse().find((m) => m.to.phone === to || m.to.email === to)
    return msg?.text.match(/\b(\d{6})\b/)?.[1]
  }
}
