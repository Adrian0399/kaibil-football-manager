import { Suspense } from "react"
import { PlayerScreen } from "@/components/screens/player"

export const metadata = { title: "Jugador" }

export default function Page() {
  return (
    <Suspense>
      <PlayerScreen />
    </Suspense>
  )
}
