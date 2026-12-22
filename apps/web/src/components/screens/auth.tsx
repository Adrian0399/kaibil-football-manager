"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { CameraIcon, CheckIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, MessageCircleIcon, ShieldCheckIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { brands } from "@/components/sport/brand/brand-switcher"
import { ApiError, api, errorMessage, upload } from "@/lib/api/client"
import { ROLE_LABELS, useInstance, useSession } from "@/lib/api/hooks"
import type { InvitePreview } from "@/lib/api/types"

// ---------------------------------------------------------------- marco

function AuthFrame({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: ReactNode; wide?: boolean }) {
  const { data } = useInstance()
  const inst = data?.setupDone ? data : null
  const name = inst?.name ?? "KaibilFootball"
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="pitch-stripes relative hidden flex-col justify-between p-10 text-white lg:flex">
        <span className="flex items-center gap-3">
          <span className="font-display flex size-11 items-center justify-center rounded-xl bg-brand text-xl font-black text-brand-contrast">{inst?.short ?? "KF"}</span>
          <span className="font-display text-2xl font-extrabold">{name}</span>
        </span>
        <div className="space-y-3">
          <p className="font-display text-6xl leading-[0.9] font-black text-balance">Tu liga, en la cancha y en el celular.</p>
          <p className="max-w-md text-white/80">Calendario, resultados en vivo, tabla y liguilla. El árbitro captura, la tabla se actualiza sola.</p>
        </div>
        <p className="text-sm text-white/60">{inst?.city}</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-10">
        <div className={cn("w-full space-y-6", wide ? "max-w-xl" : "max-w-sm")}>
          <div className="space-y-1">
            <span className="mb-4 flex items-center gap-2 lg:hidden">
              <span className="font-display flex size-9 items-center justify-center rounded-lg bg-brand text-lg font-black text-brand-contrast">{inst?.short ?? "KF"}</span>
              <span className="font-display text-xl font-extrabold">{name}</span>
            </span>
            <h1 className="font-display text-4xl leading-none font-black">{title}</h1>
            {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}

function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function PasswordInput({ id, value, onChange, autoComplete = "current-password", invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete?: string; invalid?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} className="pr-10" />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
      </button>
    </div>
  )
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}

/** Si la instancia no está configurada, todo lleva al asistente. */
function useSetupGuard() {
  const { data } = useInstance()
  const router = useRouter()
  useEffect(() => {
    if (data && !data.setupDone) router.replace("/configuracion-inicial")
  }, [data, router])
  return !!data?.setupDone
}

/** Tras entrar: refresca la sesión y va a donde se pidió. */
function useEnter() {
  const qc = useQueryClient()
  const router = useRouter()
  return async (next = "/inicio") => {
    await qc.invalidateQueries()
    router.push(next.startsWith("/") && !next.startsWith("//") ? next : "/inicio")
  }
}

// ---------------------------------------------------------------- login

export function LoginScreen() {
  const ready = useSetupGuard()
  const { user } = useSession()
  const search = useSearchParams()
  const router = useRouter()
  const enter = useEnter()
  const next = search.get("next") || "/inicio"
  const [mode, setMode] = useState<"password" | "otp">("password")
  const [id, setId] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (user) router.replace(next)
  }, [user, next, router])
  if (!ready) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      if (mode === "password") {
        await api("/auth/login", { body: { identifier: id, password } })
        return enter(next)
      }
      if (!sent) {
        await api("/auth/otp", { body: { phone: id } })
        setSent(true)
        toast("Si el teléfono está registrado, te llegó un código por WhatsApp.")
        return
      }
      await api("/auth/otp/verify", { body: { phone: id, code } })
      return enter(next)
    } catch (err) {
      setError(err instanceof ApiError && err.fields ? Object.values(err.fields)[0]! : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame title="Entrar" subtitle="Administradores, árbitros, DT y jugadores.">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm">
        {(
          [
            ["password", "Contraseña", KeyRoundIcon],
            ["otp", "Código por WhatsApp", MessageCircleIcon],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              setMode(m)
              setError("")
              setSent(false)
            }}
            className={cn("flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={mode === "password" ? "Correo o teléfono" : "Teléfono"} htmlFor="login-id">
          <Input id="login-id" autoComplete="username" inputMode={mode === "otp" ? "tel" : "email"} value={id} onChange={(e) => setId(e.target.value)} disabled={sent} autoFocus />
        </Field>
        {mode === "password" ? (
          <Field label="Contraseña" htmlFor="login-pass">
            <PasswordInput id="login-pass" value={password} onChange={setPassword} />
          </Field>
        ) : (
          sent && (
            <Field label="Código de 6 dígitos" htmlFor="login-otp" hint="Vence en 10 minutos.">
              <Input id="login-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="font-display text-center text-2xl tracking-[0.5em]" />
            </Field>
          )
        )}
        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {mode === "otp" && !sent ? "Enviarme un código" : "Entrar"}
        </Button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <Link href="/recuperar" className="text-muted-foreground hover:text-foreground hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
          <Link href="/registro" className="font-medium text-brand hover:underline">
            Tengo una invitación
          </Link>
        </div>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        ¿Solo quieres ver resultados?{" "}
        <Link href="/" className="font-medium text-foreground hover:underline">
          Entra sin cuenta
        </Link>
      </p>
    </AuthFrame>
  )
}

// ---------------------------------------------------------------- registro con invitación

export function RegisterScreen() {
  const ready = useSetupGuard()
  const search = useSearchParams()
  const enter = useEnter()
  const [code, setCode] = useState(search.get("codigo") ?? "")
  const [invite, setInvite] = useState<InvitePreview | null>(null)
  const [error, setError] = useState("")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [birth, setBirth] = useState("")
  const [photo, setPhoto] = useState<{ id: string; url: string }>()
  const [uploading, setUploading] = useState(false)
  const [accept, setAccept] = useState(false)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  if (!ready) return null

  const check = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    try {
      const p = await api<InvitePreview>(`/invites/${encodeURIComponent(code.trim())}`)
      if (p.status === "usada") return setError("Ese código ya se usó. Si es tuyo, entra con tu correo.")
      if (p.status === "vencida") return setError("La invitación venció. Pide una nueva.")
      setInvite(p)
      setName(p.name)
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? "Ese código no existe. Revisa el mensaje que te enviaron." : errorMessage(err))
    }
  }

  const isPlayer = invite?.role === "jugador"
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setFields({})
    setError("")
    setBusy(true)
    try {
      await api(`/invites/${invite!.code}/accept`, { body: { name, email, phone, password, ...(isPlayer ? { birthDate: birth || undefined, photoId: photo?.id } : {}), ...(accept ? { acceptPrivacy: true } : {}) } })
      toast.success(isPlayer ? "Cuenta creada. El administrador revisará tu registro antes de tu primer partido." : "Cuenta creada")
      await enter("/inicio")
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFields(err.fields)
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const pickPhoto = async (f: File) => {
    setUploading(true)
    try {
      setPhoto(await upload(`/invites/${invite!.code}/photo`, f, f.name))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setUploading(false)
    }
  }

  return (
    <AuthFrame title="Crear cuenta" subtitle="Necesitas el código que te envió tu DT o la liga." wide={!!invite}>
      {!invite ? (
        <form onSubmit={check} className="space-y-4">
          <Field label="Código de invitación" htmlFor="reg-code" error={error} hint="Ejemplo: TIG-2026">
            <Input id="reg-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-display text-center text-2xl tracking-widest uppercase" aria-invalid={!!error} />
          </Field>
          <Button type="submit" size="lg" className="w-full">
            Continuar
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="font-medium text-foreground hover:underline">
              Entra
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={create} className="space-y-5" noValidate>
          <div className="flex items-center gap-3 rounded-xl bg-brand-soft p-3 ring-1 ring-brand/30">
            <ShieldCheckIcon className="size-6 shrink-0 text-brand" />
            <p className="text-sm">
              {invite.by && <strong>{invite.by}</strong>} te invitó como <strong>{ROLE_LABELS[invite.role].toLowerCase()}</strong>
              {invite.team && (
                <>
                  {" "}
                  de <strong>{invite.team}</strong>
                </>
              )}
              .
            </p>
          </div>

          {isPlayer && (
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => fileRef.current?.click()} className={cn("relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1", fields.photoId ? "ring-destructive" : "ring-foreground/15")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
                {photo ? <img src={`/api${photo.url}`} alt="Tu foto" className="size-full object-cover" /> : <CameraIcon className="size-8 text-muted-foreground" />}
              </button>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">Foto de frente</p>
                <p className="text-muted-foreground">Sin lentes oscuros ni gorra. Aparece en tu credencial.</p>
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? "Subiendo…" : photo ? "Cambiar foto" : "Subir foto"}
                </Button>
                {fields.photoId && <p className="text-xs text-destructive">{fields.photoId}</p>}
              </div>
              <input ref={fileRef} type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Nombre completo" htmlFor="reg-name" error={fields.name}>
                <Input id="reg-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!fields.name} />
              </Field>
            </div>
            <Field label="Correo" htmlFor="reg-email" error={fields.email}>
              <Input id="reg-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fields.email} />
            </Field>
            <Field label="Teléfono (WhatsApp)" htmlFor="reg-phone" error={fields.phone}>
              <Input id="reg-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!fields.phone} />
            </Field>
            <Field label="Contraseña" htmlFor="reg-pass" error={fields.password} hint="Mínimo 8 caracteres.">
              <PasswordInput id="reg-pass" autoComplete="new-password" value={password} onChange={setPassword} invalid={!!fields.password} />
            </Field>
            {isPlayer && (
              <Field label="Fecha de nacimiento" htmlFor="reg-birth" error={fields.birthDate}>
                <Input id="reg-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} aria-invalid={!!fields.birthDate} />
              </Field>
            )}
          </div>

          <div className="space-y-1">
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={accept} onCheckedChange={(v) => setAccept(!!v)} className="mt-0.5" />
              <span>
                Acepto el{" "}
                <Link href="/privacidad" target="_blank" className="underline">
                  aviso de privacidad
                </Link>{" "}
                y que mis estadísticas sean públicas en la liga.
              </span>
            </label>
            {fields.acceptPrivacy && <p className="text-xs text-destructive">{fields.acceptPrivacy}</p>}
          </div>
          {error && <Alert>{error}</Alert>}

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setInvite(null)}>
              Otro código
            </Button>
            <Button type="submit" size="lg" className="flex-1" disabled={busy || uploading}>
              Crear mi cuenta
            </Button>
          </div>
        </form>
      )}
    </AuthFrame>
  )
}

// ---------------------------------------------------------------- recuperar contraseña

export function RecoverScreen() {
  const ready = useSetupGuard()
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [id, setId] = useState("")
  const [code, setCode] = useState("")
  const [p1, setP1] = useState("")
  const [p2, setP2] = useState("")
  const [error, setError] = useState("")
  if (!ready) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    try {
      if (step === 0) {
        await api("/auth/password/forgot", { body: { identifier: id } })
        setStep(1)
        return
      }
      if (p1 !== p2) return setError("Las contraseñas no coinciden.")
      await api("/auth/password/reset", { body: { identifier: id, code, password: p1 } })
      toast.success("Contraseña actualizada. Ya puedes entrar.")
      router.push("/login")
    } catch (err) {
      setError(err instanceof ApiError && err.fields ? Object.values(err.fields)[0]! : errorMessage(err))
    }
  }

  return (
    <AuthFrame title="Recuperar acceso" subtitle={step === 0 ? "Te enviamos un código a tu correo o WhatsApp." : `Si ${id} está registrado, te llegó un código.`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {step === 0 ? (
          <Field label="Correo o teléfono" htmlFor="rec-id">
            <Input id="rec-id" autoFocus value={id} onChange={(e) => setId(e.target.value)} />
          </Field>
        ) : (
          <>
            <Field label="Código" htmlFor="rec-code">
              <Input id="rec-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="font-display text-center text-2xl tracking-[0.5em]" />
            </Field>
            <Field label="Contraseña nueva" htmlFor="rec-p1" hint="Mínimo 8 caracteres.">
              <PasswordInput id="rec-p1" autoComplete="new-password" value={p1} onChange={setP1} />
            </Field>
            <Field label="Repite la contraseña" htmlFor="rec-p2">
              <PasswordInput id="rec-p2" autoComplete="new-password" value={p2} onChange={setP2} />
            </Field>
          </>
        )}
        {error && <Alert>{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" disabled={step === 0 && !id.trim()}>
          {step === 0 ? "Enviar código" : "Guardar contraseña"}
        </Button>
        <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-foreground">
          ← Volver a entrar
        </Link>
      </form>
    </AuthFrame>
  )
}

// ---------------------------------------------------------------- primer arranque

const setupSteps = ["Marca", "Administrador", "Primera sede", "Listo"]

export function SetupScreen() {
  const { data } = useInstance()
  const router = useRouter()
  const enter = useEnter()
  const [step, setStep] = useState(0)
  const [brand, setBrand] = useState({ name: "", short: "", color: brands[0]!.swatch as string, city: "" })
  const [admin, setAdmin] = useState({ name: "", email: "", phone: "", password: "" })
  const [venue, setVenue] = useState({ name: "", address: "", fields: 2, modality: "7v7", skip: false })
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState("")

  useEffect(() => {
    if (data?.setupDone) router.replace("/login")
  }, [data, router])
  if (!data || data.setupDone) return null

  const valid = [brand.name.trim().length >= 3 && !!brand.short.trim(), admin.name.trim().length >= 3 && /^\S+@\S+\.\S+$/.test(admin.email) && admin.phone.replace(/\D/g, "").length >= 10 && admin.password.length >= 8, venue.skip || (venue.name.trim().length >= 3 && venue.address.trim().length >= 5), true]

  const finish = async () => {
    setError("")
    try {
      await api("/instance/setup", { body: { brand: { ...brand, short: brand.short.toUpperCase() }, admin, ...(venue.skip ? {} : { venue: { name: venue.name, address: venue.address, fields: venue.fields, modality: venue.modality } }) } })
      await enter("/inicio")
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFields(err.fields)
      setError(errorMessage(err))
    }
  }

  return (
    <AuthFrame title="Configura tu liga" subtitle="Solo se hace una vez. Puedes cambiar todo después." wide>
      <ol className="flex gap-2">
        {setupSteps.map((s, i) => (
          <li key={s} className="flex-1 space-y-1.5">
            <span className={cn("block h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-muted")} />
            <span className={cn("flex items-center gap-1 text-xs", i === step ? "font-semibold" : "text-muted-foreground")}>
              {i < step && <CheckIcon className="size-3" />} {s}
            </span>
          </li>
        ))}
      </ol>
      <div className="space-y-4">
        {step === 0 && (
          <>
            <Field label="Nombre comercial" htmlFor="s-name" error={fields["brand.name"]}>
              <Input id="s-name" autoFocus placeholder="Ej. Las TKT" value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value, short: brand.short || e.target.value.split(" ").map((w) => w[0]).join("").slice(0, 3).toUpperCase() })} />
            </Field>
            <div className="grid grid-cols-[8rem_1fr] gap-4">
              <Field label="Siglas" htmlFor="s-short" hint="Van en el logo.">
                <Input id="s-short" maxLength={4} value={brand.short} onChange={(e) => setBrand({ ...brand, short: e.target.value.toUpperCase() })} className="font-display text-center text-xl font-black" />
              </Field>
              <Field label="Ciudad" htmlFor="s-city">
                <Input id="s-city" value={brand.city} onChange={(e) => setBrand({ ...brand, city: e.target.value })} />
              </Field>
            </div>
            <Field label="Color de la liga">
              <div className="flex flex-wrap gap-2">
                {brands.map((b) => (
                  <button key={b.id} type="button" aria-pressed={brand.color === b.swatch} onClick={() => setBrand({ ...brand, color: b.swatch })} className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", brand.color === b.swatch ? "ring-2 ring-foreground" : "ring-foreground/15")}>
                    <span className="size-5 rounded-full" style={{ backgroundColor: b.swatch }} /> {b.label}
                  </button>
                ))}
              </div>
            </Field>
          </>
        )}
        {step === 1 && (
          <>
            <p className="text-sm text-muted-foreground">Esta cuenta administra todo. Luego puedes invitar a más administradores.</p>
            <Field label="Nombre completo" htmlFor="s-aname" error={fields["admin.name"]}>
              <Input id="s-aname" autoFocus autoComplete="name" value={admin.name} onChange={(e) => setAdmin({ ...admin, name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Correo" htmlFor="s-aemail" error={fields["admin.email"]}>
                <Input id="s-aemail" type="email" autoComplete="email" value={admin.email} onChange={(e) => setAdmin({ ...admin, email: e.target.value })} />
              </Field>
              <Field label="Teléfono" htmlFor="s-aphone" error={fields["admin.phone"]}>
                <Input id="s-aphone" type="tel" autoComplete="tel" value={admin.phone} onChange={(e) => setAdmin({ ...admin, phone: e.target.value })} />
              </Field>
            </div>
            <Field label="Contraseña" htmlFor="s-apass" hint="Mínimo 8 caracteres." error={fields["admin.password"]}>
              <PasswordInput id="s-apass" autoComplete="new-password" value={admin.password} onChange={(v) => setAdmin({ ...admin, password: v })} />
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={venue.skip} onCheckedChange={(v) => setVenue({ ...venue, skip: !!v })} /> La doy de alta después
            </label>
            {!venue.skip && (
              <>
                <Field label="Nombre de la sede" htmlFor="s-vname">
                  <Input id="s-vname" placeholder="Ej. Complejo Las TKT" value={venue.name} onChange={(e) => setVenue({ ...venue, name: e.target.value })} />
                </Field>
                <Field label="Dirección" htmlFor="s-vaddr">
                  <Input id="s-vaddr" value={venue.address} onChange={(e) => setVenue({ ...venue, address: e.target.value })} />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Canchas" htmlFor="s-vfields">
                    <Input id="s-vfields" type="number" min={1} max={12} value={venue.fields} onChange={(e) => setVenue({ ...venue, fields: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })} />
                  </Field>
                  <Field label="Modalidad">
                    <div className="flex flex-wrap gap-1">
                      {["5v5", "6v6", "7v7", "9v9", "11v11"].map((m) => (
                        <button key={m} type="button" aria-pressed={venue.modality === m} onClick={() => setVenue({ ...venue, modality: m })} className={cn("rounded-md px-2 py-1.5 text-sm", venue.modality === m ? "bg-brand text-brand-contrast" : "ring-1 ring-foreground/15")}>
                          {m}
                        </button>
                      ))}
                    </div>
                  </Field>
                </div>
              </>
            )}
          </>
        )}
        {step === 3 && (
          <div className="space-y-2 rounded-2xl bg-card p-5 text-sm ring-1 ring-foreground/10">
            <p className="font-display text-2xl font-extrabold">Todo listo</p>
            <p>Marca: {brand.name} ({brand.short})</p>
            <p>Administrador: {admin.name}, {admin.email}</p>
            <p>{venue.skip ? "Sede: pendiente" : `Sede: ${venue.name}, ${venue.fields} canchas de ${venue.modality}`}</p>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
      </div>
      <div className="flex justify-between gap-2">
        {step > 0 ? (
          <Button variant="outline" onClick={() => setStep(step - 1)}>
            Atrás
          </Button>
        ) : (
          <span />
        )}
        {step < 3 ? (
          <Button disabled={!valid[step]} onClick={() => setStep(step + 1)}>
            Siguiente
          </Button>
        ) : (
          <Button onClick={finish}>Entrar al panel</Button>
        )}
      </div>
    </AuthFrame>
  )
}
