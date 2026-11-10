import Link from "next/link"
import { CalendarClockIcon, MegaphoneIcon, TrophyIcon } from "lucide-react"
import { cn } from "@/lib/utils"

type Notification = { title: string; body: string; when: string; unread: boolean; kind: "partido" | "aviso" | "resultado"; href?: string }

const icons = { partido: CalendarClockIcon, aviso: MegaphoneIcon, resultado: TrophyIcon }

/** Lista de notificaciones: recordatorios, cambios de horario y resultados. */
export function NotificationList({ items }: { items: Notification[] }) {
  return (
    <ul className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {items.map((n, i) => {
        const Icon = icons[n.kind]
        return (
          <li key={i} className={cn("relative flex gap-3 p-3", n.unread && "bg-brand-soft", n.href && "hover:bg-muted/60")}>
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full",
                n.kind === "aviso" ? "bg-pop text-pop-contrast" : "bg-brand text-brand-contrast",
              )}
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-semibold">
                  {n.href ? (
                    <Link href={n.href} className="after:absolute after:inset-0">
                      {n.title}
                    </Link>
                  ) : (
                    n.title
                  )}
                </p>
                <span className="shrink-0 text-xs text-muted-foreground">{n.when}</span>
              </div>
              <p className="text-sm text-muted-foreground">{n.body}</p>
            </div>
            {n.unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Sin leer" />}
          </li>
        )
      })}
    </ul>
  )
}
