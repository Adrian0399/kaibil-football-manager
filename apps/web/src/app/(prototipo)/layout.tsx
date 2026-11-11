import { Suspense, type ReactNode } from "react"
import { AppShell } from "@/components/screens/shell"

/** App: encabezado, navegación por rol y contenido. El shell lee la ruta, por eso va dentro de Suspense. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  )
}
