import { Suspense } from "react"
import { RefereeScreen } from "@/components/screens/referee"

export const metadata = { title: "Registro del árbitro" }

export default function Page() {
  return (
    <Suspense>
      <RefereeScreen />
    </Suspense>
  )
}
