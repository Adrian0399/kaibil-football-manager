import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Indicador del panel de administración: número grande con su etiqueta y una nota opcional. */
export function StatTile({
  label,
  value,
  note,
  icon: Icon,
  tone = "default",
}: {
  label: string
  value: string | number
  note?: string
  icon?: LucideIcon
  tone?: "default" | "brand" | "alert"
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-2xl p-4 ring-1",
        tone === "default" && "bg-card ring-foreground/10",
        tone === "brand" && "bg-brand text-brand-contrast ring-transparent",
        tone === "alert" && "bg-red-600/10 ring-red-600/25",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-sm", tone === "brand" ? "opacity-85" : "text-muted-foreground")}>{label}</span>
        {Icon && <Icon className={cn("size-4", tone === "alert" ? "text-red-600" : "opacity-70")} />}
      </div>
      <span className={cn("font-display text-5xl leading-none font-black tabular-nums", tone === "alert" && "text-red-700 dark:text-red-400")}>
        {value}
      </span>
      {note && <span className={cn("text-xs", tone === "brand" ? "opacity-80" : "text-muted-foreground")}>{note}</span>}
    </div>
  )
}
