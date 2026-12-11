import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put, Query } from "@nestjs/common"
import { z } from "zod"
import { CheckIn, CorrectResult, ForfeitInput, LineupInput, MatchEventInput, MatchQuery, MatchStatusChange, Penalties, QuickResult, Sign, StartPeriod } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { parse } from "../common/validate"
import { RealtimeService } from "../realtime/realtime.service"
import { MatchesService } from "./matches.service"

const Id = z.uuid()
const CAPTORS = ["admin", "asistente", "arbitro"] as const

@Controller("matches")
export class MatchesController {
  constructor(
    @Inject(MatchesService) private readonly matches: MatchesService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  /** Ejecuta un cambio y, ya confirmado, avisa a quien esté viendo el partido. */
  private async changed<T>(id: string, fn: Promise<T>) {
    const r = await fn
    this.realtime.match(id)
    return r
  }

  @Public()
  @Get()
  list(@Query() q: unknown, @OptionalAuth() a?: AuthContext) {
    return this.matches.list(parse(MatchQuery, q), a)
  }

  @Public()
  @Get(":id")
  get(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.matches.get(parse(Id, id), a)
  }

  @Roles("admin", "dt", "delegado")
  @Put(":id/lineup")
  @HttpCode(204)
  lineup(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.setLineup(a, parse(Id, id), parse(LineupInput, body)))
  }

  @Roles(...CAPTORS)
  @Post(":id/checkin")
  @HttpCode(200)
  checkIn(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.checkIn(a, parse(Id, id), parse(CheckIn, body)))
  }

  @Roles(...CAPTORS)
  @Post(":id/start")
  @HttpCode(200)
  start(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.start(a, parse(Id, id), parse(StartPeriod, body).period))
  }

  @Roles(...CAPTORS)
  @Post(":id/halftime")
  @HttpCode(200)
  halftime(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.changed(id, this.matches.halftime(a, parse(Id, id)))
  }

  @Roles(...CAPTORS)
  @Post(":id/finish")
  @HttpCode(200)
  finish(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.changed(id, this.matches.finish(a, parse(Id, id)))
  }

  @Roles(...CAPTORS)
  @Post(":id/events")
  addEvent(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.addEvent(a, parse(Id, id), parse(MatchEventInput, body)))
  }

  @Roles(...CAPTORS)
  @Post(":id/events/undo")
  @HttpCode(200)
  undo(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.changed(id, this.matches.undoLast(a, parse(Id, id)))
  }

  @Roles(...CAPTORS)
  @Delete(":id/events/:eventId")
  voidEvent(@Auth() a: AuthContext, @Param("id") id: string, @Param("eventId") eventId: string) {
    return this.changed(id, this.matches.voidEvent(a, parse(Id, id), parse(Id, eventId)))
  }

  @Roles(...CAPTORS)
  @Post(":id/quick-result")
  @HttpCode(200)
  quick(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.quickResult(a, parse(Id, id), parse(QuickResult, body)))
  }

  @Roles(...CAPTORS)
  @Post(":id/penalties")
  @HttpCode(200)
  penalties(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.penalties(a, parse(Id, id), parse(Penalties, body)))
  }

  @Roles(...CAPTORS)
  @Post(":id/sign")
  @HttpCode(200)
  sign(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.sign(a, parse(Id, id), parse(Sign, body ?? {}).notes))
  }

  @Roles(...CAPTORS)
  @Post(":id/forfeit")
  @HttpCode(200)
  forfeit(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.forfeit(a, parse(Id, id), parse(ForfeitInput, body)))
  }

  @Roles("admin")
  @Put(":id/result")
  correct(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.correct(a, parse(Id, id), parse(CorrectResult, body)))
  }

  @Roles("admin")
  @Post(":id/status")
  @HttpCode(200)
  status(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.changed(id, this.matches.changeStatus(a, parse(Id, id), parse(MatchStatusChange, body)))
  }
}
