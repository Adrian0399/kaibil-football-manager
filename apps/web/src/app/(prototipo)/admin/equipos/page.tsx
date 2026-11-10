import { Suspense } from "react"
import { TeamsAdminScreen } from "@/components/screens/admin-ops"

export const metadata = { title: "Equipos" }

export default function Page() {
  return (
    <Suspense>
      <TeamsAdminScreen />
    </Suspense>
  )
}
