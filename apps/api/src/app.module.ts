import { Module, type DynamicModule } from "@nestjs/common"
import { APP_FILTER, APP_GUARD } from "@nestjs/core"
import type { Database } from "@kaibil/db"
import { AuditController } from "./audit/audit.controller"
import { AuditService } from "./audit/audit.service"
import { AuthController } from "./auth/auth.controller"
import { AuthGuard } from "./auth/auth.guard"
import { AuthService } from "./auth/auth.service"
import type { Messenger } from "./auth/messenger"
import { ErrorFilter } from "./common/errors"
import { DB, ENV, MESSENGER, STORAGE } from "./common/tokens"
import { FilesController, FilesService } from "./files/files.controller"
import type { Storage } from "./files/storage"
import { VenuesController, VenuesService } from "./venues/venues.controller"
import { LeaguesController, LeaguesService } from "./leagues/leagues.controller"
import { SeasonsController } from "./seasons/seasons.controller"
import { SeasonsService } from "./seasons/seasons.service"
import { TeamsController, TeamsService } from "./teams/teams.controller"
import { MatchesController } from "./matches/matches.controller"
import { MatchesService } from "./matches/matches.service"
import { CompetitionController } from "./competition/competition.controller"
import { CompetitionService } from "./competition/competition.service"
import { PaymentsService } from "./payments/payments.service"
import { RealtimeService } from "./realtime/realtime.service"
import type { Env } from "./env"
import { HealthController } from "./health.controller"
import { InstanceController, InstanceService } from "./instance/instance.controller"
import { InvitesController, InvitesService } from "./invites/invites.controller"
import { NotificationsController } from "./notifications/notifications.controller"
import { NotificationsService } from "./notifications/notifications.service"
import { UsersController, UsersService } from "./users/users.controller"

@Module({})
export class AppModule {
  static create(deps: { env: Env; db: Database; messenger: Messenger; storage: Storage }): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, AuthController, InstanceController, UsersController, InvitesController, AuditController, NotificationsController, FilesController, VenuesController, LeaguesController, SeasonsController, TeamsController, MatchesController, CompetitionController],
      providers: [
        { provide: ENV, useValue: deps.env },
        { provide: DB, useValue: deps.db },
        { provide: MESSENGER, useValue: deps.messenger },
        { provide: STORAGE, useValue: deps.storage },
        FilesService,
        VenuesService,
        LeaguesService,
        SeasonsService,
        TeamsService,
        MatchesService,
        CompetitionService,
        PaymentsService,
        RealtimeService,
        AuditService,
        NotificationsService,
        AuthService,
        InstanceService,
        UsersService,
        InvitesService,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    }
  }
}
