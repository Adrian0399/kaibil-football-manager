import { Suspense } from "react"
import { NotificationsScreen } from "@/components/screens/notifications"

export const metadata = { title: "Avisos" }

export default function Page() {
  return (
    <Suspense>
      <NotificationsScreen />
    </Suspense>
  )
}
