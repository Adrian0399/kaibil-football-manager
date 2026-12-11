import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post } from "@nestjs/common"
import { z } from "zod"
import { CloneSeason, Enroll, MatchSchedulePatch, SeasonInput, SeasonPatch } from "@kaibil/contracts"
import { Auth, OptionalAuth, Public, Roles, type AuthContext } from "../common/auth-context"
import { parse } from "../common/validate"
import { RealtimeService } from "../realtime/realtime.service"
import { SeasonsService } from "./seasons.service"

const Id = z.uuid()

@Controller()
export class SeasonsController {
  constructor(
    @Inject(SeasonsService) private readonly seasons: SeasonsService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  @Roles("admin")
  @Post("seasons")
  create(@Auth() a: AuthContext, @Body() body: unknown) {
    return this.seasons.create(a, parse(SeasonInput, body))
  }

  @Public()
  @Get("seasons/:id")
  get(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.seasons.get(parse(Id, id), a)
  }

  @Roles("admin")
  @Patch("seasons/:id")
  update(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.seasons.update(a, parse(Id, id), parse(SeasonPatch, body))
  }

  @Roles("admin")
  @Post("seasons/:id/clone")
  clone(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.seasons.clone(a, parse(Id, id), parse(CloneSeason, body))
  }

  @Roles("admin")
  @Post("seasons/:id/teams")
  enroll(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    return this.seasons.enroll(a, parse(Id, id), parse(Enroll, body))
  }

  @Roles("admin")
  @Delete("seasons/:id/teams/:seasonTeamId")
  withdraw(@Auth() a: AuthContext, @Param("id") id: string, @Param("seasonTeamId") st: string) {
    return this.seasons.withdraw(a, parse(Id, id), parse(Id, st))
  }

  @Roles("admin")
  @Get("seasons/:id/calendar/preview")
  preview(@Param("id") id: string) {
    return this.seasons.preview(parse(Id, id))
  }

  @Roles("admin")
  @Post("seasons/:id/calendar")
  generate(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.seasons.generate(a, parse(Id, id))
  }

  @Roles("admin")
  @Post("seasons/:id/publish")
  @HttpCode(200)
  publish(@Auth() a: AuthContext, @Param("id") id: string) {
    return this.seasons.publish(a, parse(Id, id))
  }

  @Public()
  @Get("seasons/:id/rounds")
  rounds(@Param("id") id: string, @OptionalAuth() a?: AuthContext) {
    return this.seasons.rounds(parse(Id, id), a)
  }

  @Roles("admin")
  @Patch("matches/:id/schedule")
  async move(@Auth() a: AuthContext, @Param("id") id: string, @Body() body: unknown) {
    const res = await this.seasons.moveMatch(a, parse(Id, id), parse(MatchSchedulePatch, body))
    this.realtime.match(id)
    return res
  }
}
