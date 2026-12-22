"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { CameraIcon, LogOutIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { ApiError, api, errorMessage, fileUrl, upload } from "@/lib/api/client"
import { ROLE_LABELS, useAct, useApi, useSession } from "@/lib/api/hooks"
import type { PlayerDetail, SessionUser } from "@/lib/api/types"
import { RequireAuth, ScreenHeader } from "./shell"

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
      <h2 className="font-display text-2xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}

const POSITIONS = [
  ["POR", "Portero"],
  ["DEF", "Defensa"],
  ["MED", "Medio"],
  ["DEL", "Delantero"],
] as const

function ProfileForm({ user }: { user: SessionUser }) {
  const act = useAct()
  const qc = useQueryClient()
  const router = useRouter()
  const player = useApi<PlayerDetail>(["player", user.playerId], user.playerId ? `/players/${user.playerId}` : null)
  const [form, setForm] = useState({ name: user.name, email: user.email, phone: user.phone })
  const [prefs, setPrefs] = useState(user.prefs)
  const [nick, setNick] = useState<string | null>(null)
  const [pos, setPos] = useState<string | null>(null)
  const [foot, setFoot] = useState<string | null>(null)
  const [current, setCurrent] = useState("")
  const [pass, setPass] = useState("")
  const [fields, setFields] = useState<Record<string, string>>({})
  const fileRef = useRef<HTMLInputElement>(null)
  const p = player.data

  const save = async () => {
    setFields({})
    const ok = await act(() => api("/me", { method: "PATCH", body: { ...form, prefs } }), { onFields: setFields, invalidate: [["me"]] })
    if (ok && p && (nick !== null || pos !== null || foot !== null)) await act(() => api(`/players/${p.id}`, { method: "PATCH", body: { ...(nick !== null ? { nickname: nick || null } : {}), ...(pos !== null ? { position: pos } : {}), ...(foot !== null ? { foot } : {}) } }), { invalidate: [["player"]] })
    if (ok) toast.success("Perfil guardado")
  }

  const changePhoto = async (f: File) => {
    try {
      // Jugadores: foto de jugador (credencial). Resto: foto de perfil.
      const up = await upload(`/files?purpose=${p ? "foto_jugador" : "foto_usuario"}`, f, f.name)
      if (p) await api(`/players/${p.id}`, { method: "PATCH", body: { photoId: up.id } })
      await qc.invalidateQueries()
      toast.success("Foto actualizada")
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="space-y-6">
        <Card title="Datos de la cuenta">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => fileRef.current?.click()} className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1 ring-foreground/15" aria-label="Cambiar foto">
              {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
              {(p?.photoUrl ?? user.photoUrl) ? <img src={fileUrl(p?.photoUrl ?? user.photoUrl)} alt="" className="size-full object-cover" /> : <CameraIcon className="size-8 text-muted-foreground" />}
            </button>
            <div className="space-y-1 text-sm">
              <p className="text-muted-foreground">{p ? "Sale en tu credencial y en el pase de lista." : "Foto de perfil."}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                Cambiar foto
              </Button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && changePhoto(e.target.files[0])} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-name">Nombre completo</Label>
              <Input id="pf-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!fields.name} />
              {fields.name && <p className="text-xs text-destructive">{fields.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-email">Correo</Label>
              <Input id="pf-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-invalid={!!fields.email} />
              {fields.email && <p className="text-xs text-destructive">{fields.email}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-phone">Teléfono (WhatsApp)</Label>
              <Input id="pf-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-invalid={!!fields.phone} />
              {fields.phone && <p className="text-xs text-destructive">{fields.phone}</p>}
            </div>
          </div>
        </Card>

        {p && (
          <Card title="Como jugador">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pf-nick">Apodo</Label>
                <Input id="pf-nick" value={nick ?? p.nickname ?? ""} onChange={(e) => setNick(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Pierna hábil</Label>
                <div className="flex gap-1">
                  {["derecha", "izquierda", "ambas"].map((f) => (
                    <Button key={f} type="button" size="sm" variant={(foot ?? p.foot) === f ? "default" : "outline"} onClick={() => setFoot(f)}>
                      {f[0]!.toUpperCase() + f.slice(1)}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Posición preferida</Label>
                <div className="flex flex-wrap gap-1">
                  {POSITIONS.map(([v, l]) => (
                    <Button key={v} type="button" size="sm" variant={(pos ?? p.position) === v ? "default" : "outline"} onClick={() => setPos(v)}>
                      {l}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Juegas en {p.teams.map((t) => t.team).join(" y ") || "ningún equipo"}. El dorsal lo asigna tu DT.{" "}
              <Link href={`/jugadores/${p.id}`} className="text-brand hover:underline">
                Ver mi ficha
              </Link>
            </p>
          </Card>
        )}
        <div className="flex justify-end">
          <Button onClick={save}>Guardar cambios</Button>
        </div>
      </div>

      <div className="space-y-6">
        <Card title="Roles">
          <ul className="space-y-1.5 text-sm">
            {user.roles.map((r) => (
              <li key={r}>{ROLE_LABELS[r]}</li>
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
              <Switch id={`pref-${k}`} checked={prefs[k]} onCheckedChange={(v) => setPrefs({ ...prefs, [k]: v })} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Se guardan con “Guardar cambios”.</p>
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
            onClick={async () => {
              try {
                await api("/auth/password/change", { body: { current, password: pass } })
                setCurrent("")
                setPass("")
                toast.success("Contraseña actualizada. Cerramos tus otras sesiones.")
              } catch (e) {
                toast.error(e instanceof ApiError ? e.message : errorMessage(e))
              }
            }}
          >
            Cambiar contraseña
          </Button>
        </Card>
        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            await api("/auth/logout", { method: "POST" }).catch(() => {})
            qc.clear()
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
  const { user } = useSession()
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
