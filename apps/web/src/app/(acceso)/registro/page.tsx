import { Suspense } from "react"
import { RegisterScreen } from "@/components/screens/auth"

export const metadata = { title: "Crear cuenta" }

export default function Page() {
  return (
    <Suspense>
      <RegisterScreen />
    </Suspense>
  )
}
