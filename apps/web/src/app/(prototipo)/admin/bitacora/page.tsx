import { Suspense } from "react"
import { AuditScreen } from "@/components/screens/admin"

export const metadata = { title: "Bitácora" }

export default function Page() {
  return (
    <Suspense>
      <AuditScreen />
    </Suspense>
  )
}
