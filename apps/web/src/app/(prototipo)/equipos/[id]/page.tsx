import { Suspense } from "react"
import { TeamScreen } from "@/components/screens/team"

export const metadata = { title: "Equipo" }

export default function Page() {
  return (
    <Suspense>
      <TeamScreen />
    </Suspense>
  )
}
