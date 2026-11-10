import { Suspense } from "react"
import { LoginScreen } from "@/components/screens/auth"

export const metadata = { title: "Entrar" }

export default function Page() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  )
}
