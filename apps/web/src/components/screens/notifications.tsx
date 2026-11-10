"use client"

import { BellOffIcon, CheckCheckIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { NotificationList } from "@/components/sport/admin/notification-list"
import { myNotifications, timeAgo } from "@/lib/proto/selectors"
import { useNow, useProto } from "@/lib/proto/store"
import { RequireAuth, ScreenHeader } from "./shell"

export function NotificationsScreen() {
  const { state, dispatch } = useProto()
  const now = useNow(30_000)
  const mine = myNotifications(state).sort((a, b) => b.at - a.at)
  const unread = mine.filter((n) => n.unread).length

  return (
    <RequireAuth>
      <ScreenHeader
        title="Avisos"
        description={unread ? `${unread} sin leer` : "Estás al día"}
        actions={
          unread > 0 && (
            <Button variant="outline" onClick={() => dispatch({ type: "readNotifications", ids: mine.filter((n) => n.unread).map((n) => n.id) })}>
              <CheckCheckIcon /> Marcar todo como leído
            </Button>
          )
        }
      />
      <div className="max-w-2xl">
        {mine.length ? (
          <NotificationList items={mine.map((n) => ({ title: n.title, body: n.body, when: now ? timeAgo(n.at, now) : "", unread: n.unread, kind: n.kind, href: n.href }))} />
        ) : (
          <EmptyState icon={BellOffIcon} title="Sin avisos" description="Aquí verás cambios de horario, resultados y suspensiones." />
        )}
      </div>
    </RequireAuth>
  )
}
