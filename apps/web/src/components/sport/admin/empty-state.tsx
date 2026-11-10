import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

/** Estado vacío: explica qué falta y ofrece la acción para resolverlo. */
export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Icon className="size-7" />
      </span>
      <div className="space-y-1">
        <h3 className="font-display text-2xl font-bold">{title}</h3>
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}
