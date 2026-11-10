"use client"

import { BellIcon, LogOutIcon, MenuIcon, UserRoundIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { RoleBadge, type Role } from "@/components/sport/brand/badges"

const nav = ["Inicio", "Ligas", "Calendario", "Tablas", "Estadísticas", "Sedes"]

/** Barra superior de la instancia: logo del dueño, navegación y menú del usuario. */
export function AppHeader({ owner, user, roles, active = "Inicio" }: { owner: string; user: string; roles: Role[]; active?: string }) {
  const initials = owner
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase()

  return (
    <header className="flex h-14 items-center gap-3 rounded-2xl bg-brand-deep px-3 text-white">
      <Sheet>
        <SheetTrigger render={<Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white md:hidden" aria-label="Abrir menú" />}>
          <MenuIcon />
        </SheetTrigger>
        <SheetContent side="left">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">{owner}</SheetTitle>
          </SheetHeader>
          <nav className="flex flex-col px-4">
            {nav.map((n) => (
              <a key={n} href="#" className={cn("rounded-md px-3 py-2 text-sm", n === active ? "bg-brand text-brand-contrast" : "hover:bg-muted")}>
                {n}
              </a>
            ))}
          </nav>
        </SheetContent>
      </Sheet>

      <a href="#" className="flex items-center gap-2">
        <span className="font-display flex size-9 items-center justify-center rounded-lg bg-brand text-lg font-black text-brand-contrast">
          {initials}
        </span>
        <span className="font-display hidden text-xl font-extrabold sm:block">{owner}</span>
      </a>

      <nav className="ml-4 hidden flex-1 items-center gap-1 md:flex">
        {nav.map((n) => (
          <a
            key={n}
            href="#"
            aria-current={n === active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm",
              n === active ? "bg-white/15 font-semibold" : "text-white/75 hover:bg-white/10 hover:text-white",
            )}
          >
            {n}
          </a>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon" className="relative text-white hover:bg-white/10 hover:text-white" aria-label="Notificaciones">
          <BellIcon />
          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-pop" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<button type="button" className="flex size-9 items-center justify-center rounded-full bg-white/15 text-sm font-semibold outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/50" />}
            aria-label="Menú de usuario"
          >
            {user
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="space-y-1.5">
                <p className="font-semibold text-foreground">{user}</p>
                <div className="flex flex-wrap gap-1">
                  {roles.map((r) => (
                    <RoleBadge key={r} role={r} />
                  ))}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <UserRoundIcon /> Mi perfil
            </DropdownMenuItem>
            <DropdownMenuItem>
              <BellIcon /> Notificaciones
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive">
              <LogOutIcon /> Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
