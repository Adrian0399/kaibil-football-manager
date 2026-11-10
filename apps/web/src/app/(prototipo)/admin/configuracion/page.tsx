import { Suspense } from "react"
import { SettingsScreen } from "@/components/screens/admin"

export const metadata = { title: "Configuración" }

export default function Page() {
  return (
    <Suspense>
      <SettingsScreen />
    </Suspense>
  )
}
