"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { CameraIcon, LogOutIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { positionNames, type PositionCode } from "@/components/demo/data"
import { readPhoto } from "@/lib/proto/photo"
import { me, teamsOfPlayer } from "@/lib/proto/selectors"
import { stamp, useProto } from "@/lib/proto/store"
import { ROLE_LABELS, type PlayerRec, type UserRec } from "@/lib/proto/types"
import { RequireAuth, ScreenHeader } from "./shell"

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
      <h2 className="font-display text-2xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}

function ProfileForm({ user }: { user: UserRec }) {
  const { state, dispatch, logout } = useProto()
  const router = useRouter()
  const [u, setU] = useState(user)
  const player = user.playerId ? state.players[user.playerId] : undefined
  const [p, setP] = useState<PlayerRec | undefined>(player)
  const [current, setCurrent] = useState("")
  const [pass, setPass] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  const dirty = JSON.stringify(u) !== JSON.stringify(user) || JSON.stringify(p) !== JSON.stringify(player)
  const emailTaken = state.users.some((x) => x.id !== u.id && x.email.toLowerCase() === u.email.trim().toLowerCase())
  const teams = user.playerId ? teamsOfPlayer(state, user.playerId) : []

  const save = () => {
    dispatch({ type: "updateUser", userId: u.id, patch: { name: u.name.trim(), email: u.email.trim(), phone: u.phone.trim(), photo: u.photo, prefs: u.prefs }, at: stamp(), who: u.name, log: "actualizó su perfil" })
    if (p) dispatch({ type: "updatePlayer", playerId: p.id, patch: { name: u.name.trim(), nickname: p.nickname, position: p.position, foot: p.foot, photo: u.photo } })
    toast.success("Perfil guardado")
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="space-y-6">
        <Card title="Datos de la cuenta">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => fileRef.current?.click()} className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1 ring-foreground/15" aria-label="Cambiar foto">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto local */}
              {u.photo ? <img src={u.photo} alt="" className="size-full object-cover" /> : <CameraIcon className="size-8 text-muted-foreground" />}
            </button>
            <div className="space-y-1 text-sm">
              <p className="text-muted-foreground">{player ? "Sale en tu credencial y en el pase de lista." : "Foto de perfil."}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                Cambiar foto
              </Button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) setU({ ...u, photo: await readPhoto(f) })
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-name">Nombre completo</Label>
              <Input id="pf-name" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-email">Correo</Label>
              <Input id="pf-email" type="email" value={u.email} onChange={(e) => setU({ ...u, email: e.target.value })} aria-invalid={emailTaken} />
              {emailTaken && <p className="text-xs text-destructive">Ese correo ya lo usa otra cuenta.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-phone">Teléfono (WhatsApp)</Label>
              <Input id="pf-phone" type="tel" value={u.phone} onChange={(e) => setU({ ...u, phone: e.target.value })} />
            </div>
          </div>
        </Card>

        {p && (
          <Card title="Como jugador">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pf-nick">Apodo</Label>
                <Input id="pf-nick" value={p.nickname ?? ""} onChange={(e) => setP({ ...p, nickname: e.target.value || undefined })} />
              </div>
              <div className="space-y-1.5">
                <Label>Pierna hábil</Label>
                <div className="flex gap-1">
                  {(["Derecha", "Izquierda", "Ambas"] as const).map((f) => (
                    <Button key={f} type="button" size="sm" variant={(p.foot ?? "Derecha") === f ? "default" : "outline"} onClick={() => setP({ ...p, foot: f })}>
                      {f}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Posición preferida</Label>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(positionNames) as PositionCode[]).map((pos) => (
                    <Button key={pos} type="button" size="sm" variant={p.position === pos ? "default" : "outline"} onClick={() => setP({ ...p, position: pos })}>
                      {positionNames[pos]}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Juegas en {teams.map((t) => t.name).join(" y ") || "ningún equipo"}. El dorsal lo asigna tu DT.{" "}
              <Link href={`/jugadores/${p.id}`} className="text-brand hover:underline">
                Ver mi ficha
              </Link>
            </p>
          </Card>
        )}

        <div className="flex justify-end">
          <Button disabled={!dirty || u.name.trim().length < 3 || emailTaken} onClick={save}>
            Guardar cambios
          </Button>
        </div>
      </div>

      <div className="space-y-6">
        <Card title="Roles">
          <ul className="space-y-1.5 text-sm">
            {user.roles.map((r) => (
              <li key={r} className="flex items-center justify-between">
                {ROLE_LABELS[r]}
                {r === "dt" && <span className="text-muted-foreground">{user.teamIds.map((t) => state.teams[t]?.name).join(", ")}</span>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Los roles los asigna el administrador.</p>
        </Card>

        <Card title="Avisos">
          {(
            [
              ["whatsapp", "WhatsApp"],
              ["email", "Correo"],
              ["push", "Notificaciones del navegador"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="flex items-center justify-between">
              <Label htmlFor={`pref-${k}`}>{label}</Label>
              <Switch id={`pref-${k}`} checked={u.prefs[k]} onCheckedChange={(v) => setU({ ...u, prefs: { ...u.prefs, [k]: v } })} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Recordatorio 24 h y 2 h antes de cada partido, cambios de horario y resultados.</p>
        </Card>

        <Card title="Contraseña">
          <div className="space-y-1.5">
            <Label htmlFor="pf-cur">Contraseña actual</Label>
            <Input id="pf-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-new">Nueva contraseña</Label>
            <Input id="pf-new" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
          <Button
            variant="outline"
            disabled={!current || pass.length < 8}
            onClick={() => {
              if (current !== user.password) return toast.error("La contraseña actual no coincide")
              dispatch({ type: "updateUser", userId: user.id, patch: { password: pass }, at: stamp(), who: user.name, log: "cambió su contraseña" })
              setCurrent("")
              setPass("")
              toast.success("Contraseña actualizada")
            }}
          >
            Cambiar contraseña
          </Button>
        </Card>

        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            logout()
            router.push("/login")
          }}
        >
          <LogOutIcon /> Cerrar sesión
        </Button>
      </div>
    </div>
  )
}

export function ProfileScreen() {
  const { state } = useProto()
  const user = me(state)
  return (
    <RequireAuth>
      {user && (
        <>
          <ScreenHeader title="Mi perfil" description={user.email} />
          <ProfileForm key={user.id} user={user} />
        </>
      )}
    </RequireAuth>
  )
}
