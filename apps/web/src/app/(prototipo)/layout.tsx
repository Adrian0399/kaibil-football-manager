import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { ProtoShell } from "@/components/screens/shell"
import { ProtoStoreProvider } from "@/lib/proto/store"

function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-10">
      <Skeleton className="h-10 w-1/3" />
      <Skeleton className="h-48 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    </div>
  )
}

/** Prototipo navegable: todas las pantallas comparten el estado de la demo. */
export default function PrototypeLayout({ children }: { children: ReactNode }) {
  return (
    <ProtoStoreProvider fallback={<Loading />}>
      <ProtoShell>{children}</ProtoShell>
    </ProtoStoreProvider>
  )
}
