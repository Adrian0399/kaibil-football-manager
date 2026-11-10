import { Suspense } from "react"
import { RecoverScreen } from "@/components/screens/auth"

export const metadata = { title: "Recuperar acceso" }

export default function Page() {
  return (
    <Suspense>
      <RecoverScreen />
    </Suspense>
  )
}
