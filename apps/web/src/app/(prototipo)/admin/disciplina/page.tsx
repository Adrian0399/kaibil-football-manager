import { Suspense } from "react"
import { DisciplineScreen } from "@/components/screens/admin-ops"

export const metadata = { title: "Disciplina" }

export default function Page() {
  return (
    <Suspense>
      <DisciplineScreen />
    </Suspense>
  )
}
