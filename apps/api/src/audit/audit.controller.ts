import { Controller, Get, Inject, Query } from "@nestjs/common"
import { z } from "zod"
import { Roles } from "../common/auth-context"
import { parse } from "../common/validate"
import { AuditService } from "./audit.service"

const Query_ = z.object({
  entity: z.string().max(40).optional(),
  userId: z.uuid().optional(),
  q: z.string().trim().max(80).optional(),
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

@Controller("audit")
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Roles("admin")
  @Get()
  list(@Query() q: unknown) {
    const p = parse(Query_, q)
    return this.audit.list({ entity: p.entity, userId: p.userId, search: p.q, before: p.cursor, limit: p.limit })
  }
}
