import { Suspense } from "react"
import { PaymentsScreen } from "@/components/screens/admin-ops"

export const metadata = { title: "Pagos" }

export default function Page() {
  return (
    <Suspense>
      <PaymentsScreen />
    </Suspense>
  )
}
