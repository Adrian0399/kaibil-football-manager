import { Suspense } from "react"
import { UsersScreen } from "@/components/screens/admin"

export const metadata = { title: "Usuarios" }

export default function Page() {
  return (
    <Suspense>
      <UsersScreen />
    </Suspense>
  )
}
