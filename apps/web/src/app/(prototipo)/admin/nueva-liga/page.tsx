import { Suspense } from "react"
import { NewLeagueScreen } from "@/components/screens/new-league"

export const metadata = { title: "Nueva liga" }

export default function Page() {
  return (
    <Suspense>
      <NewLeagueScreen />
    </Suspense>
  )
}
