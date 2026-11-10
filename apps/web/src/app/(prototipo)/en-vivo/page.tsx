import { Suspense } from "react"
import { LiveScreen } from "@/components/screens/live"

export const metadata = { title: "En vivo" }

export default function Page() {
  return (
    <Suspense>
      <LiveScreen />
    </Suspense>
  )
}
