import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Query } from "@nestjs/common"
import { z } from "zod"
import { AdjustmentInput, CancelCharge, ChargeInput, LiftSanction, PaymentsQuery, PayInput, SanctionInput, StandingsQuery } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { parse } from "../common/validate"
import { PaymentsService } from "../payments/payments.service"
import { CompetitionService } from "./competition.service"

const Id = z.uuid()

@Controller()
export class CompetitionController {
  constructor(
    @Inject(CompetitionService) private readonly competition: CompetitionService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Public()
  @Get("seasons/:id/standings")
  standings(@Param("id") id: string, @Query() q: unknown, @OptionalAuth() a?: AuthContext) {
    return this.competition.standings(parse(Id, id), parse(StandingsQuery, q), a)
  }

  @Public()
  @Get("seasons/:id/stats")
  stats(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.competition.stats(parse(Id, id), a)
  }

  @Public()
  @Get("seasons/:id/playoffs")
  bracket(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.competition.bracket(parse(Id, id), a)
  }

  @Roles("admin")
  @Post("seasons/:id/playoffs")
  createPlayoffs(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.competition.createPlayoffs(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("seasons/:id/playoffs/advance")
  @HttpCode(200)
  advance(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.competition.advance(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("seasons/:id/close")
  @HttpCode(200)
  close(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.competition.close(a, parse(Id, id))
  }

  @Public()
  @Get("leagues/:id/champions")
  champions(@Param("id") id: string) {
    return this.competition.champions(parse(Id, id))
  }

  @Roles("admin", "dt", "delegado")
  @Get("seasons/:id/sanctions")
  sanctions(@Param("id") id: string, @Query("active") active?: string) {
    return this.competition.sanctions(parse(Id, id), active === undefined ? undefined : active === "true")
  }

  @Roles("admin")
  @Post("sanctions")
  addSanction(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.competition.addSanction(a, parse(SanctionInput, body))
  }

  @Roles("admin")
  @Post("sanctions/:id/lift")
  @HttpCode(204)
  lift(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.competition.liftSanction(a, parse(Id, id), parse(LiftSanction, body).reason)
  }

  @Public()
  @Get("seasons/:id/adjustments")
  adjustments(@Param("id") id: string) {
    return this.competition.adjustments(parse(Id, id))
  }

  @Roles("admin")
  @Post("seasons/:id/adjustments")
  addAdjustment(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.competition.addAdjustment(a, parse(Id, id), parse(AdjustmentInput, body))
  }

  @Roles("admin")
  @Delete("adjustments/:id")
  @HttpCode(204)
  removeAdjustment(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.competition.removeAdjustment(a, parse(Id, id))
  }

  // ---------------------------------------------------------------- pagos

  @Roles("admin")
  @Get("payments")
  listPayments(@Query() q: unknown) {
    return this.payments.list(parse(PaymentsQuery, q))
  }

  @Roles("admin")
  @Get("seasons/:id/payments/summary")
  summary(@Param("id") id: string) {
    return this.payments.summary(parse(Id, id))
  }

  @Roles("admin", "dt", "delegado")
  @Get("season-teams/:id/account")
  account(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.payments.account(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("payments")
  charge(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.payments.charge(a, parse(ChargeInput, body))
  }

  @Roles("admin")
  @Post("payments/:id/pay")
  @HttpCode(200)
  pay(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.payments.pay(a, parse(Id, id), parse(PayInput, body).method)
  }

  @Roles("admin")
  @Post("payments/:id/cancel")
  @HttpCode(204)
  cancel(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.payments.cancel(a, parse(Id, id), parse(CancelCharge, body).reason)
  }
}

