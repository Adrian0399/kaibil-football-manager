"use client"

import { BellOffIcon, CheckCheckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { NotificationList } from "@/components/sport/admin/notification-list"
import { api } from "@/lib/api/client"
import { useAct, useNotifications } from "@/lib/api/hooks"
import { timeAgo, useNow } from "./common"
import { Query, RequireAuth, ScreenHeader } from "./shell"

function List() {
  const q = useNotifications(true)
  const act = useAct()
  const now = useNow(30_000)
  return (
    <Query q={q}>
      {(d) => (
        <>
          <ScreenHeader
            title="Avisos"
            description={d.unread ? `${d.unread} sin leer` : "Estás al día"}
            actions={
              d.unread > 0 && (
                <Button variant="outline" onClick={() => act(() => api("/notifications/read", { body: {} }), { invalidate: [["notifications"]] })}>
                  <CheckCheckIcon /> Marcar todo como leído
                </Button>
              )
            }
          />
          <div className="max-w-2xl">
            {d.items.length ? (
              <NotificationList items={d.items.map((n) => ({ title: n.title, body: n.body, when: now ? timeAgo(n.createdAt, now) : "", unread: !n.readAt, kind: n.kind, href: n.href ?? undefined }))} />
            ) : (
              <EmptyState icon={BellOffIcon} title="Sin avisos" description="Aquí verás cambios de horario, resultados y suspensiones." />
            )}
          </div>
        </>
      )}
    </Query>
  )
}

export function NotificationsScreen() {
  return (
    <RequireAuth>
      <List />
    </RequireAuth>
  )
}
