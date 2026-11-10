import { Controller, Get, Inject } from "@nestjs/common"
import { sql } from "drizzle-orm"
import type { Database } from "@kaibil/db"
import { Public } from "./common/auth-context"
import { DB } from "./common/tokens"

/** Para el monitoreo de disponibilidad (ROADMAP 8.2). */
@Controller("health")
export class HealthController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Public()
  @Get()
  async health() {
    await this.db.execute(sql`select 1`)
    return { ok: true }
  }
}
