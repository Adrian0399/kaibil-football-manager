import { Suspense } from "react"
import { LeagueScreen } from "@/components/screens/leagues"

export const metadata = { title: "Liga" }

export default function Page() {
  return (
    <Suspense>
      <LeagueScreen />
    </Suspense>
  )
}
