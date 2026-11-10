import { Suspense } from "react"
import { VenuesScreen } from "@/components/screens/venues"

export const metadata = { title: "Sedes" }

export default function Page() {
  return (
    <Suspense>
      <VenuesScreen />
    </Suspense>
  )
}
