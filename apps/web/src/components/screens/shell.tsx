"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import {
  BellIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  HouseIcon,
  LayoutGridIcon,
  ListOrderedIcon,
  LogInIcon,
  LogOutIcon,
  MapPinIcon,
  MoonIcon,
  PlusIcon,
  RadioIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  ShirtIcon,
  SparklesIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { me, myNotifications, myPlayerId, myTeamId } from "@/lib/proto/selectors"
import { useProto } from "@/lib/proto/store"
import { ROLE_LABELS, type ProtoRole, type ProtoView, type UserRole } from "@/lib/proto/types"

type NavItem = { href: string; label: string; icon: LucideIcon; live?: boolean }

function navFor(view: ProtoView): NavItem[] {
  const role = view.role
  const live: NavItem[] = view.config.modules.envivo ? [{ href: "/en-vivo", label: "En vivo", icon: RadioIcon, live: true }] : []
  const home: NavItem = role === "publico" ? { href: "/", label: "Inicio", icon: HouseIcon } : { href: "/inicio", label: "Inicio", icon: HouseIcon }
  const base: NavItem[] = [home, { href: "/ligas", label: "Ligas", icon: ListOrderedIcon }, ...live, { href: "/calendario", label: "Calendario", icon: CalendarDaysIcon }]
  if (role === "admin") return [...base, { href: "/admin", label: "Administrar", icon: LayoutGridIcon }]
  if (role === "dt") {
    const teamId = myTeamId(view)
    return teamId ? [...base, { href: `/equipos/${teamId}`, label: "Mi equipo", icon: ShirtIcon }] : base
  }
  if (role === "jugador") {
    const pid = myPlayerId(view)
    return pid ? [...base, { href: `/jugadores/${pid}`, label: "Mi ficha", icon: UserRoundIcon }] : base
  }
  if (role === "publico") return [...base, { href: "/sedes", label: "Sedes", icon: MapPinIcon }]
  return base
}

function isActive(pathname: string, href: string) {
  if (href === "/" || href === "/inicio") return pathname === href
  return pathname === href || pathname.startsWith(href + "/")
}

/** Siglas y nombre de la instancia (marca del dueño). */
export function InstanceMark({ className }: { className?: string }) {
  const { state } = useProto()
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span className="font-display flex size-9 items-center justify-center rounded-lg bg-brand text-lg font-black text-brand-contrast">{state.config.short || "KF"}</span>
      <span className="font-display text-xl font-extrabold">{state.config.name || "KaibilFootball"}</span>
    </span>
  )
}

function UserMenu() {
  const { state, session, login, logout, reset, wipe } = useProto()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const user = me(state)
  if (!user || !session) return null
  const initials = user.name.split(" ").slice(0, 2).map((p) => p[0]).join("")

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button type="button" className="flex items-center gap-2 rounded-md py-1 pr-1 pl-1 outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-white/40" />}>
        {user.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto local (data URL)
          <img src={user.photo} alt="" className="size-8 rounded-full object-cover" />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-white/15 text-sm font-bold">{initials}</span>
        )}
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-semibold">{user.name.split(" ").slice(0, 2).join(" ")}</span>
          <span className="block text-[11px] text-white/70">{ROLE_LABELS[session.role]}</span>
        </span>
        <ChevronDownIcon className="size-4 text-white/70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        {user.roles.length > 1 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Entrar como</DropdownMenuLabel>
              {user.roles.map((r: UserRole) => (
                <DropdownMenuItem
                  key={r}
                  onClick={() => {
                    login(user.id, r)
                    router.push("/inicio")
                  }}
                >
                  <span className={cn("size-2 rounded-full", r === session.role ? "bg-brand" : "bg-muted")} /> {ROLE_LABELS[r]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/perfil")}>
          <UserRoundIcon /> Mi perfil
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <MoonIcon /> {resolvedTheme === "dark" ? "Modo claro" : "Modo oscuro"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Demo</DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => {
              reset()
              logout()
              router.push("/login")
              toast.success("Datos de la demo reiniciados")
            }}
          >
            <RotateCcwIcon /> Reiniciar datos
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              wipe()
              router.push("/configuracion-inicial")
            }}
          >
            <SparklesIcon /> Instancia nueva (primer arranque)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => router.push("/laboratorio")}>
            <LayoutGridIcon /> Laboratorio de UI
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            logout()
            router.push("/login")
          }}
        >
          <LogOutIcon /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ProtoShell({ children }: { children: ReactNode }) {
  const { state } = useProto()
  const pathname = usePathname()
  const router = useRouter()
  const nav = navFor(state)
  const unread = myNotifications(state).filter((n) => n.unread).length
  const anyLive = state.matches.some((m) => m.status === "en-vivo" || m.status === "medio-tiempo")
  const logged = state.role !== "publico"

  // Instancia sin configurar: todo lleva al asistente de primer arranque
  useEffect(() => {
    if (!state.config.setupDone) router.replace("/configuracion-inicial")
  }, [state.config.setupDone, router])
  if (!state.config.setupDone) return null

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-40 bg-brand-deep text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href={logged ? "/inicio" : "/"} className="shrink-0">
            <InstanceMark />
          </Link>
          <nav className="ml-4 hidden flex-1 items-center gap-1 md:flex" aria-label="Principal">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isActive(pathname, n.href) ? "page" : undefined}
                className={cn("relative rounded-md px-3 py-1.5 text-sm", isActive(pathname, n.href) ? "bg-white/15 font-semibold" : "text-white/75 hover:bg-white/10 hover:text-white")}
              >
                {n.label}
                {n.live && anyLive && <span className="absolute top-1 right-1 size-1.5 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />}
              </Link>
            ))}
            {state.role === "admin" && (
              <Link href="/admin/nueva-liga" className="ml-1 flex items-center gap-1 rounded-md bg-pop-ink px-3 py-1.5 text-sm font-semibold text-pop-ink-contrast hover:opacity-90">
                <PlusIcon className="size-4" /> Nueva liga
              </Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {logged ? (
              <>
                <Link href="/notificaciones" aria-label={`Avisos${unread ? `, ${unread} sin leer` : ""}`} className="relative flex size-9 items-center justify-center rounded-md hover:bg-white/10">
                  <BellIcon className="size-5" />
                  {unread > 0 && (
                    <span className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-pop-ink text-[10px] font-bold text-pop-ink-contrast">{unread}</span>
                  )}
                </Link>
                <UserMenu />
              </>
            ) : (
              <Button size="sm" className="bg-white text-brand-deep hover:bg-white/90" render={<Link href={`/login?next=${encodeURIComponent(pathname)}`} />} nativeButton={false}>
                <LogInIcon /> Entrar
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>

      <footer className="hidden border-t py-6 text-center text-xs text-muted-foreground md:block">
        {[state.config.name, state.config.city, state.config.contactPhone, "Hecho con KaibilFootball"].filter(Boolean).join(" · ")}
      </footer>

      {/* Navegación inferior en móvil */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 px-2 pt-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] backdrop-blur md:hidden" aria-label="Principal móvil">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(nav.length, 5)}, minmax(0, 1fr))` }}>
          {nav.slice(0, 5).map(({ href, label, icon: Icon, live }) => {
            const on = isActive(pathname, href)
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px]", on ? "font-semibold text-brand" : "text-muted-foreground")}>
                <Icon className="size-5" />
                {label}
                {live && anyLive && <span className="absolute top-1 right-[28%] size-2 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

/**
 * Protege una pantalla: sin sesión manda a /login (y regresa después); con otro rol muestra un aviso.
 * En producción esto lo valida también el backend en cada endpoint.
 */
export function RequireAuth({ roles, children }: { roles?: ProtoRole[]; children: ReactNode }) {
  const { state } = useProto()
  const router = useRouter()
  const pathname = usePathname()
  const anon = state.role === "publico"
  useEffect(() => {
    if (anon) router.replace(`/login?next=${encodeURIComponent(pathname)}`)
  }, [anon, pathname, router])
  if (anon) return null
  if (roles && !roles.includes(state.role)) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <ShieldAlertIcon className="size-10 text-muted-foreground" />
        <h1 className="font-display text-4xl font-black">No tienes acceso a esta sección</h1>
        <p className="text-muted-foreground">Tu rol actual es {ROLE_LABELS[state.role as UserRole]}.</p>
        <Button render={<Link href="/inicio" />} nativeButton={false}>
          Ir a mi inicio
        </Button>
      </div>
    )
  }
  return <>{children}</>
}

/** Encabezado de pantalla con título, descripción y acciones. */
export function ScreenHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 space-y-1">
      {back && (
        <Link href={back.href} className="text-sm text-muted-foreground hover:text-foreground">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl leading-none font-black sm:text-5xl">{title}</h1>
          {description && <p className="mt-1 text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}

export function NotFound({ what, href, label }: { what: string; href: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <h1 className="font-display text-4xl font-black">No encontramos {what}</h1>
      <p className="text-muted-foreground">Puede que la demo se haya reiniciado.</p>
      <Button render={<Link href={href} />} nativeButton={false}>
        {label}
      </Button>
    </div>
  )
}
