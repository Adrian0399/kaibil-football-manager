"use client"

import type { ReactNode } from "react"
import { ApiProvider, SessionProvider } from "@/lib/api/hooks"

/** Datos de la API (caché compartida) y sesión, para toda la app. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ApiProvider>
      <SessionProvider>{children}</SessionProvider>
    </ApiProvider>
  )
}
