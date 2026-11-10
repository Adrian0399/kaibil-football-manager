import { Suspense } from "react"
import { ProfileScreen } from "@/components/screens/profile"

export const metadata = { title: "Mi perfil" }

export default function Page() {
  return (
    <Suspense>
      <ProfileScreen />
    </Suspense>
  )
}
