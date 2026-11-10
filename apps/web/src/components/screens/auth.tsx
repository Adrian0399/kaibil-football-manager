"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { CameraIcon, CheckIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, MessageCircleIcon, ShieldCheckIcon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { brands } from "@/components/sport/brand/brand-switcher"
import { DEMO_PASSWORD, uid } from "@/lib/proto/seed"
import { readPhoto } from "@/lib/proto/photo"
import { stamp, useProto } from "@/lib/proto/store"
import { ROLE_LABELS, type InstanceConfig, type UserRec, type VenueRec } from "@/lib/proto/types"
import { defaultConfig } from "@/lib/proto/seed"

const DEMO_OTP = "123456"

// ---------------------------------------------------------------- marco

function AuthFrame({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: ReactNode; wide?: boolean }) {
  const { state } = useProto()
  const name = state.config.name || "KaibilFootball"
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="pitch-stripes relative hidden flex-col justify-between p-10 text-white lg:flex">
        <span className="flex items-center gap-3">
          <span className="font-display flex size-11 items-center justify-center rounded-xl bg-brand text-xl font-black text-brand-contrast">{state.config.short || "KF"}</span>
          <span className="font-display text-2xl font-extrabold">{name}</span>
        </span>
        <div className="space-y-3">
          <p className="font-display text-6xl leading-[0.9] font-black text-balance">Tu liga, en la cancha y en el celular.</p>
          <p className="max-w-md text-white/80">Calendario, resultados en vivo, tabla y liguilla. El árbitro captura, la tabla se actualiza sola.</p>
        </div>
        <p className="text-sm text-white/60">{state.config.city}</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-10">
        <div className={cn("w-full space-y-6", wide ? "max-w-xl" : "max-w-sm")}>
          <div className="space-y-1">
            <span className="mb-4 flex items-center gap-2 lg:hidden">
              <span className="font-display flex size-9 items-center justify-center rounded-lg bg-brand text-lg font-black text-brand-contrast">{state.config.short || "KF"}</span>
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

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "")

function findUser(users: UserRec[], id: string) {
  const n = normalize(id)
  return users.find((u) => normalize(u.email) === n || normalize(u.phone) === n || normalize(u.phone) === n.replace(/^\+?52/, ""))
}

/** Si la instancia no está configurada, todo lleva al asistente. */
function useSetupGuard() {
  const { state } = useProto()
  const router = useRouter()
  useEffect(() => {
    if (!state.config.setupDone) router.replace("/configuracion-inicial")
  }, [state.config.setupDone, router])
  return state.config.setupDone
}

// ---------------------------------------------------------------- login

const demoAccounts = [
  { id: "u-admin", label: "Administrador", who: "Adrián Olvera" },
  { id: "u-carlos", label: "Árbitro", who: "Carlos Ruiz" },
  { id: "u-jorge", label: "Director técnico", who: "Jorge Medina, Tigres FC" },
  { id: "u-luis", label: "Jugador", who: "Luis Ángel Ramírez" },
]

export function LoginScreen() {
  const { state, login, session } = useProto()
  const router = useRouter()
  const search = useSearchParams()
  const ready = useSetupGuard()
  const next = search.get("next") || "/inicio"
  const [mode, setMode] = useState<"password" | "otp">("password")
  const [id, setId] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState("")

  useEffect(() => {
    if (session) router.replace(next)
  }, [session, next, router])

  if (!ready) return null

  const enter = (u: UserRec) => {
    if (!u.active) return setError("Tu cuenta está desactivada. Habla con el administrador de la liga.")
    login(u.id)
    toast.success(`Hola, ${u.name.split(" ")[0]}`)
    router.push(next.startsWith("/") ? next : "/inicio")
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError("")
    const u = findUser(state.users, id)
    if (mode === "password") {
      if (!u || u.password !== password) return setError("El correo, teléfono o contraseña no coinciden.")
      return enter(u)
    }
    if (!otpSent) {
      if (!u) return setError("No encontramos una cuenta con ese teléfono.")
      setOtpSent(true)
      toast(`Código enviado por WhatsApp. En la demo es ${DEMO_OTP}.`)
      return
    }
    if (otp !== DEMO_OTP) return setError("El código no es correcto.")
    enter(u!)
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
              setOtpSent(false)
            }}
            className={cn("flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label={mode === "password" ? "Correo o teléfono" : "Teléfono"} htmlFor="login-id">
          <Input id="login-id" autoComplete="username" inputMode={mode === "otp" ? "tel" : "email"} value={id} onChange={(e) => setId(e.target.value)} disabled={otpSent} autoFocus />
        </Field>
        {mode === "password" ? (
          <Field label="Contraseña" htmlFor="login-pass">
            <PasswordInput id="login-pass" value={password} onChange={setPassword} />
          </Field>
        ) : (
          otpSent && (
            <Field label="Código de 6 dígitos" htmlFor="login-otp" hint="Vence en 10 minutos.">
              <Input id="login-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} className="font-display text-center text-2xl tracking-[0.5em]" />
            </Field>
          )
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full">
          {mode === "otp" && !otpSent ? "Enviarme un código" : "Entrar"}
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

      <section className="space-y-2 rounded-2xl border border-dashed p-4">
        <p className="text-sm font-semibold">Cuentas de la demo</p>
        <p className="text-xs text-muted-foreground">
          Contraseña de todas: <code className="rounded bg-muted px-1">{DEMO_PASSWORD}</code>
        </p>
        <div className="grid gap-2">
          {demoAccounts.map((a) => {
            const u = state.users.find((x) => x.id === a.id)
            if (!u) return null
            return (
              <button key={a.id} type="button" onClick={() => enter(u)} className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ring-1 ring-foreground/10 hover:bg-muted">
                <span>
                  <span className="block font-semibold">{a.label}</span>
                  <span className="text-xs text-muted-foreground">{a.who}</span>
                </span>
                <span className="text-xs text-muted-foreground">{u.email}</span>
              </button>
            )
          })}
        </div>
      </section>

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
  const { state, dispatch, login } = useProto()
  const router = useRouter()
  const search = useSearchParams()
  const ready = useSetupGuard()
  const [code, setCode] = useState(search.get("codigo") ?? "")
  const [checked, setChecked] = useState<string | null>(null)
  const invite = checked ? state.invites.find((i) => i.code === checked) : undefined
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [birth, setBirth] = useState("")
  const [photo, setPhoto] = useState<string>()
  const [accept, setAccept] = useState(false)
  const [error, setError] = useState("")
  const [tried, setTried] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  if (!ready) return null

  const check = (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    const inv = state.invites.find((i) => i.code === c)
    if (!inv) return setError("Ese código no existe. Revisa el mensaje que te enviaron.")
    if (inv.usedBy) return setError("Ese código ya se usó. Si es tuyo, entra con tu correo.")
    setError("")
    setChecked(c)
    setName(inv.name)
    if (/\d/.test(inv.contact)) setPhone(inv.contact)
    else setEmail(inv.contact)
  }

  const isPlayer = invite?.role === "jugador"
  const emailTaken = state.users.some((u) => normalize(u.email) === normalize(email))
  const errors = {
    name: name.trim().length < 3 ? "Escribe tu nombre completo." : "",
    email: !/^\S+@\S+\.\S+$/.test(email) ? "Escribe un correo válido." : emailTaken ? "Ya hay una cuenta con ese correo." : "",
    phone: phone.replace(/\D/g, "").length < 10 ? "El teléfono debe tener 10 dígitos." : "",
    password: password.length < 8 ? "Mínimo 8 caracteres." : "",
    birth: isPlayer && !birth ? "Necesaria para validar la categoría." : "",
    photo: isPlayer && !photo ? "La foto es obligatoria: el árbitro la usa en el pase de lista." : "",
    accept: !accept ? "Acepta el aviso de privacidad." : "",
  }
  const valid = Object.values(errors).every((x) => !x)

  const create = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!valid || !invite) return
    const user: UserRec = {
      id: uid("u"),
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password,
      roles: [invite.role],
      playerId: invite.playerId,
      teamIds: invite.role === "dt" && invite.teamId ? [invite.teamId] : [],
      active: true,
      photo,
      createdAt: stamp(),
      prefs: { whatsapp: true, email: true, push: false },
    }
    dispatch({ type: "acceptInvite", code: invite.code, user, at: stamp() })
    if (invite.playerId && birth) {
      const [y, m, d] = birth.split("-")
      dispatch({ type: "updatePlayer", playerId: invite.playerId, patch: { birthDate: `${d}/${m}/${y}`, photo } })
    }
    login(user.id, invite.role)
    toast.success(isPlayer ? "Cuenta creada. El administrador revisará tu registro antes de tu primer partido." : "Cuenta creada")
    router.push("/inicio")
  }

  const team = invite?.teamId ? state.teams[invite.teamId] : undefined
  const league = team ? state.leagues.find((l) => l.id === team.leagueId) : undefined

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
              <strong>{invite.createdBy}</strong> te invitó como <strong>{ROLE_LABELS[invite.role].toLowerCase()}</strong>
              {team && (
                <>
                  {" "}
                  de <strong>{team.name}</strong> en {league?.name}
                </>
              )}
              .
            </p>
          </div>

          {isPlayer && (
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => fileRef.current?.click()} className={cn("relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted ring-1", tried && errors.photo ? "ring-destructive" : "ring-foreground/15")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
                {photo ? <img src={photo} alt="Tu foto" className="size-full object-cover" /> : <CameraIcon className="size-8 text-muted-foreground" />}
              </button>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">Foto de frente</p>
                <p className="text-muted-foreground">Sin lentes oscuros ni gorra. Aparece en tu credencial.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  {photo ? "Cambiar foto" : "Subir foto"}
                </Button>
                {tried && errors.photo && <p className="text-xs text-destructive">{errors.photo}</p>}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="user"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) setPhoto(await readPhoto(f))
                }}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Nombre completo" htmlFor="reg-name" error={tried ? errors.name : ""}>
                <Input id="reg-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
              </Field>
            </div>
            <Field label="Correo" htmlFor="reg-email" error={tried ? errors.email : ""}>
              <Input id="reg-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={tried && !!errors.email} />
            </Field>
            <Field label="Teléfono (WhatsApp)" htmlFor="reg-phone" error={tried ? errors.phone : ""}>
              <Input id="reg-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} />
            </Field>
            <Field label="Contraseña" htmlFor="reg-pass" error={tried ? errors.password : ""} hint="Mínimo 8 caracteres.">
              <PasswordInput id="reg-pass" autoComplete="new-password" value={password} onChange={setPassword} invalid={tried && !!errors.password} />
            </Field>
            {isPlayer && (
              <Field label="Fecha de nacimiento" htmlFor="reg-birth" error={tried ? errors.birth : ""}>
                <Input id="reg-birth" type="date" value={birth} onChange={(e) => setBirth(e.target.value)} aria-invalid={tried && !!errors.birth} />
              </Field>
            )}
          </div>

          <div className="space-y-1">
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={accept} onCheckedChange={(v) => setAccept(!!v)} className="mt-0.5" />
              <span>Acepto el aviso de privacidad y que mis estadísticas sean públicas en la liga.</span>
            </label>
            {tried && errors.accept && <p className="text-xs text-destructive">{errors.accept}</p>}
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setChecked(null)}>
              Otro código
            </Button>
            <Button type="submit" size="lg" className="flex-1">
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
  const { state, dispatch } = useProto()
  const router = useRouter()
  const ready = useSetupGuard()
  const [step, setStep] = useState(0)
  const [id, setId] = useState("")
  const [code, setCode] = useState("")
  const [p1, setP1] = useState("")
  const [p2, setP2] = useState("")
  const [error, setError] = useState("")
  if (!ready) return null
  const user = findUser(state.users, id)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (step === 0) {
      // Por seguridad la respuesta es la misma exista o no la cuenta
      setStep(1)
      toast(`Si la cuenta existe, enviamos un código. En la demo es ${DEMO_OTP}.`)
      return
    }
    if (code !== DEMO_OTP || !user) return setError("El código no es correcto o ya venció.")
    if (p1.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.")
    if (p1 !== p2) return setError("Las contraseñas no coinciden.")
    dispatch({ type: "updateUser", userId: user.id, patch: { password: p1 }, at: stamp(), who: user.name, log: "cambió su contraseña" })
    toast.success("Contraseña actualizada. Ya puedes entrar.")
    router.push("/login")
  }

  return (
    <AuthFrame title="Recuperar acceso" subtitle={step === 0 ? "Te enviamos un código a tu correo o WhatsApp." : `Escribe el código que enviamos a ${id}.`}>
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
            <Field label="Contraseña nueva" htmlFor="rec-p1">
              <PasswordInput id="rec-p1" autoComplete="new-password" value={p1} onChange={setP1} />
            </Field>
            <Field label="Repite la contraseña" htmlFor="rec-p2">
              <PasswordInput id="rec-p2" autoComplete="new-password" value={p2} onChange={setP2} />
            </Field>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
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
  const { state, dispatch, login } = useProto()
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [config, setConfig] = useState<InstanceConfig>(() => ({ ...defaultConfig(false), name: "", short: "" }))
  const [admin, setAdmin] = useState({ name: "", email: "", phone: "", password: "" })
  const [venue, setVenue] = useState({ name: "", address: "", fields: 2, modality: "7v7", skip: false })
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (state.config.setupDone) router.replace("/login")
  }, [state.config.setupDone, router])
  if (state.config.setupDone) return null

  const valid = [
    config.name.trim().length >= 3 && config.short.trim().length >= 1,
    admin.name.trim().length >= 3 && /^\S+@\S+\.\S+$/.test(admin.email) && admin.phone.replace(/\D/g, "").length >= 10 && admin.password.length >= 8,
    venue.skip || (venue.name.trim().length >= 3 && venue.address.trim().length >= 5),
    true,
  ]

  const next = () => {
    setTried(true)
    if (!valid[step]) return
    setTried(false)
    setStep(step + 1)
  }

  const finish = () => {
    const at = stamp()
    const user: UserRec = { id: uid("u"), ...admin, roles: ["admin"], teamIds: [], active: true, createdAt: at, prefs: { whatsapp: true, email: true, push: true } }
    const v: VenueRec | undefined = venue.skip
      ? undefined
      : {
          id: uid("v"),
          name: venue.name.trim(),
          address: venue.address.trim(),
          hours: "Lunes a domingo, 8:00 a 23:00",
          services: ["estacionamiento", "baños"],
          mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(venue.address)}`,
          fields: Array.from({ length: venue.fields }, (_, i) => ({ id: uid("f"), name: `Cancha ${i + 1}`, surface: "sintetico" as const, modalities: [venue.modality], lights: true, roofed: false })),
        }
    dispatch({ type: "setup", config: { ...config, name: config.name.trim(), short: config.short.trim().toUpperCase() }, admin: user, venue: v, at })
    login(user.id, "admin")
    router.push("/inicio")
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
            <Field label="Nombre comercial" htmlFor="s-name" error={tried && config.name.trim().length < 3 ? "Mínimo 3 letras." : ""}>
              <Input id="s-name" autoFocus placeholder="Ej. Las TKT" value={config.name} onChange={(e) => setConfig({ ...config, name: e.target.value, short: config.short || e.target.value.split(" ").map((w) => w[0]).join("").slice(0, 3).toUpperCase() })} />
            </Field>
            <div className="grid grid-cols-[8rem_1fr] gap-4">
              <Field label="Siglas" htmlFor="s-short" hint="Van en el logo.">
                <Input id="s-short" maxLength={3} value={config.short} onChange={(e) => setConfig({ ...config, short: e.target.value.toUpperCase() })} className="font-display text-center text-xl font-black" />
              </Field>
              <Field label="Ciudad" htmlFor="s-city">
                <Input id="s-city" value={config.city} onChange={(e) => setConfig({ ...config, city: e.target.value })} />
              </Field>
            </div>
            <Field label="Color de la liga">
              <div className="flex flex-wrap gap-2">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={config.brand === b.id}
                    onClick={() => {
                      setConfig({ ...config, brand: b.id })
                      document.documentElement.setAttribute("data-brand", b.id)
                    }}
                    className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1", config.brand === b.id ? "ring-2 ring-foreground" : "ring-foreground/15")}
                  >
                    <span className="size-5 rounded-full" style={{ backgroundColor: b.swatch }} /> {b.label}
                  </button>
                ))}
              </div>
            </Field>
            <div className="flex items-center gap-3 rounded-xl bg-brand-deep p-4 text-white">
              <span className="font-display flex size-11 items-center justify-center rounded-xl bg-brand text-xl font-black text-brand-contrast">{config.short || "?"}</span>
              <span className="font-display text-2xl font-extrabold">{config.name || "Tu liga"}</span>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-muted-foreground">Esta cuenta administra todo: sedes, ligas, usuarios y pagos. Luego puedes invitar a más administradores.</p>
            <Field label="Nombre completo" htmlFor="s-aname" error={tried && admin.name.trim().length < 3 ? "Escribe tu nombre." : ""}>
              <Input id="s-aname" autoFocus autoComplete="name" value={admin.name} onChange={(e) => setAdmin({ ...admin, name: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Correo" htmlFor="s-aemail" error={tried && !/^\S+@\S+\.\S+$/.test(admin.email) ? "Correo no válido." : ""}>
                <Input id="s-aemail" type="email" autoComplete="email" value={admin.email} onChange={(e) => setAdmin({ ...admin, email: e.target.value })} />
              </Field>
              <Field label="Teléfono" htmlFor="s-aphone" error={tried && admin.phone.replace(/\D/g, "").length < 10 ? "10 dígitos." : ""}>
                <Input id="s-aphone" type="tel" autoComplete="tel" value={admin.phone} onChange={(e) => setAdmin({ ...admin, phone: e.target.value })} />
              </Field>
            </div>
            <Field label="Contraseña" htmlFor="s-apass" error={tried && admin.password.length < 8 ? "Mínimo 8 caracteres." : ""}>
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
                <Field label="Nombre de la sede" htmlFor="s-vname" error={tried && venue.name.trim().length < 3 ? "Mínimo 3 letras." : ""}>
                  <Input id="s-vname" placeholder="Ej. Complejo Las TKT" value={venue.name} onChange={(e) => setVenue({ ...venue, name: e.target.value })} />
                </Field>
                <Field label="Dirección" htmlFor="s-vaddr" error={tried && venue.address.trim().length < 5 ? "Escribe la dirección." : ""}>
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
          <div className="space-y-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
            <p className="font-display text-2xl font-extrabold">Todo listo</p>
            <ul className="space-y-1.5 text-sm">
              <li className="flex gap-2">
                <CheckIcon className="size-4 text-emerald-600" /> Marca: {config.name} ({config.short})
              </li>
              <li className="flex gap-2">
                <CheckIcon className="size-4 text-emerald-600" /> Administrador: {admin.name}, {admin.email}
              </li>
              <li className="flex gap-2">
                <CheckIcon className="size-4 text-emerald-600" /> {venue.skip ? "Sede: pendiente" : `Sede: ${venue.name}, ${venue.fields} canchas de ${venue.modality}`}
              </li>
            </ul>
            <p className="text-sm text-muted-foreground">Siguiente paso: crear tu primera liga e invitar a los DT.</p>
          </div>
        )}
      </div>

      <div className="flex justify-between gap-2">
        {step > 0 ? (
          <Button variant="outline" onClick={() => setStep(step - 1)}>
            Atrás
          </Button>
        ) : (
          <span />
        )}
        {step < 3 ? <Button onClick={next}>Siguiente</Button> : <Button onClick={finish}>Entrar al panel</Button>}
      </div>
    </AuthFrame>
  )
}
