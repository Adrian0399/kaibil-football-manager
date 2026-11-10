import { Suspense } from "react"
import { SetupScreen } from "@/components/screens/auth"

export const metadata = { title: "Configura tu liga" }

export default function Page() {
  return (
    <Suspense>
      <SetupScreen />
    </Suspense>
  )
}
