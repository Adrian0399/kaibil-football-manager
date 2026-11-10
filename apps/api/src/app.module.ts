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
import { DB, ENV, MESSENGER } from "./common/tokens"
import type { Env } from "./env"
import { HealthController } from "./health.controller"
import { InstanceController, InstanceService } from "./instance/instance.controller"
import { InvitesController, InvitesService } from "./invites/invites.controller"
import { NotificationsController } from "./notifications/notifications.controller"
import { NotificationsService } from "./notifications/notifications.service"
import { UsersController, UsersService } from "./users/users.controller"

@Module({})
export class AppModule {
  static create(deps: { env: Env; db: Database; messenger: Messenger }): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, AuthController, InstanceController, UsersController, InvitesController, AuditController, NotificationsController],
      providers: [
        { provide: ENV, useValue: deps.env },
        { provide: DB, useValue: deps.db },
        { provide: MESSENGER, useValue: deps.messenger },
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
