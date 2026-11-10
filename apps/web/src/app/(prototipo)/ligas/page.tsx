import { Suspense } from "react"
import { LeaguesScreen } from "@/components/screens/leagues"

export const metadata = { title: "Ligas" }

export default function Page() {
  return (
    <Suspense>
      <LeaguesScreen />
    </Suspense>
  )
}
