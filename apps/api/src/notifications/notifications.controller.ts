import { Body, Controller, Get, HttpCode, Inject, Post, Query } from "@nestjs/common"
import { z } from "zod"
import { Auth, type AuthContext } from "../common/auth-context"
import { parse } from "../common/validate"
import { NotificationsService } from "./notifications.service"

@Controller("notifications")
export class NotificationsController {
  constructor(@Inject(NotificationsService) private readonly notifications: NotificationsService) {}

  @Get()
  list(@Auth() a: AuthContext, @Query() q: unknown) {
    const p = parse(z.object({ cursor: z.uuid().optional(), limit: z.coerce.number().int().min(1).max(100).default(30), unread: z.enum(["true", "false"]).optional() }), q)
    return this.notifications.list(a.userId, { cursor: p.cursor, limit: p.limit, unread: p.unread === "true" })
  }

  /** Sin ids: marca todas como leídas. */
  @Post("read")
  @HttpCode(204)
  async read(@Auth() a: AuthContext, @Body() body: unknown) {
    const { ids } = parse(z.object({ ids: z.array(z.uuid()).max(200).optional() }), body ?? {})
    await this.notifications.markRead(a.userId, ids)
  }
}
