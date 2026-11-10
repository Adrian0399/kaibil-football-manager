import { Suspense } from "react"
import { AdminHubScreen } from "@/components/screens/admin"

export const metadata = { title: "Administrar" }

export default function Page() {
  return (
    <Suspense>
      <AdminHubScreen />
    </Suspense>
  )
}
