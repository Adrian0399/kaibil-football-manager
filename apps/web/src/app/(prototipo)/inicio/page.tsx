import { Suspense } from "react"
import { HomeScreen } from "@/components/screens/home"

export const metadata = { title: "Inicio" }

export default function Page() {
  return (
    <Suspense>
      <HomeScreen />
    </Suspense>
  )
}
