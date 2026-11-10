"use client"

import { useState } from "react"
import { CalendarDaysIcon, HouseIcon, ListOrderedIcon, RadioIcon, UserRoundIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const items = [
  { id: "inicio", label: "Inicio", icon: HouseIcon },
  { id: "calendario", label: "Calendario", icon: CalendarDaysIcon },
  { id: "vivo", label: "En vivo", icon: RadioIcon, live: true },
  { id: "tabla", label: "Tabla", icon: ListOrderedIcon },
  { id: "perfil", label: "Perfil", icon: UserRoundIcon },
]

/** Navegación inferior para móvil. Fija al fondo de la pantalla en la app real. */
export function BottomNav({ className }: { className?: string }) {
  const [active, setActive] = useState("inicio")
  return (
    <nav className={cn("grid grid-cols-5 rounded-2xl bg-card p-1 ring-1 ring-foreground/10", className)} aria-label="Navegación principal">
      {items.map(({ id, label, icon: Icon, live }) => {
        const on = id === active
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActive(id)}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              on ? "bg-brand text-brand-contrast" : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" />
            {label}
            {live && !on && <span className="absolute top-1.5 right-[30%] size-2 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />}
          </button>
        )
      })}
    </nav>
  )
}
