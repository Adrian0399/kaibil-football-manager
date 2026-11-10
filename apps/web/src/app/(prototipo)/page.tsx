import { Suspense } from "react"
import { PublicHomeScreen } from "@/components/screens/public-home"

export const metadata = { title: "Inicio" }

export default function Page() {
  return (
    <Suspense>
      <PublicHomeScreen />
    </Suspense>
  )
}
