import { Suspense } from "react"
import { MatchScreen } from "@/components/screens/match"

export const metadata = { title: "Partido" }

export default function Page() {
  return (
    <Suspense>
      <MatchScreen />
    </Suspense>
  )
}
