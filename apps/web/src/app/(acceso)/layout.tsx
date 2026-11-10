import type { ReactNode } from "react"
import { ProtoStoreProvider } from "@/lib/proto/store"

/** Pantallas de acceso: sin encabezado ni navegación. */
export default function AccessLayout({ children }: { children: ReactNode }) {
  return <ProtoStoreProvider fallback={<div className="min-h-screen" />}>{children}</ProtoStoreProvider>
}
