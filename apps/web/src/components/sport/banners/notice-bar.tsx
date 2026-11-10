import { CloudRainIcon, InfoIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

const tones = {
  info: { icon: InfoIcon, className: "bg-brand-soft ring-brand/30" },
  clima: { icon: CloudRainIcon, className: "bg-sky-500/12 ring-sky-500/30" },
  urgente: { icon: TriangleAlertIcon, className: "bg-pop text-pop-contrast ring-transparent" },
}

/** Aviso para toda la liga: lluvia, reprogramaciones, pagos. */
export function NoticeBar({ tone = "info", children, action }: { tone?: keyof typeof tones; children: ReactNode; action?: ReactNode }) {
  const t = tones[tone]
  const Icon = t.icon
  return (
    <div role="status" className={cn("flex items-center gap-3 rounded-xl px-4 py-3 text-sm ring-1 ring-inset", t.className)}>
      <Icon className="size-5 shrink-0" />
      <p className="flex-1">{children}</p>
      {action}
      <button type="button" aria-label="Cerrar aviso" className="rounded-md p-1 opacity-70 hover:opacity-100">
        <XIcon className="size-4" />
      </button>
    </div>
  )
}
