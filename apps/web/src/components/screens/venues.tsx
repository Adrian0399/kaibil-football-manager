"use client"

import { useState } from "react"
import { BanIcon, MapPinIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { Field, Surface, Venue } from "@/components/demo/data"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { SurfaceBadge } from "@/components/sport/brand/badges"
import { FieldOccupancy } from "@/components/sport/venues/field-occupancy"
import { VenueCard } from "@/components/sport/venues/venue-card"
import { addDays, uid } from "@/lib/proto/seed"
import { formatDate, whoName } from "@/lib/proto/selectors"
import { stamp, useProto, useToday } from "@/lib/proto/store"
import type { VenueRec } from "@/lib/proto/types"
import { MatchList, Section } from "./common"
import { ScreenHeader } from "./shell"

const surfaces: { id: Surface; label: string }[] = [
  { id: "sintetico", label: "Sintético" },
  { id: "natural", label: "Natural" },
  { id: "cemento", label: "Cemento" },
  { id: "duela", label: "Duela" },
]
const modalities = ["5v5", "6v6", "7v7", "9v9", "11v11"]
const services: { id: Venue["services"][number]; label: string }[] = [
  { id: "estacionamiento", label: "Estacionamiento" },
  { id: "vestidores", label: "Vestidores" },
  { id: "baños", label: "Baños" },
  { id: "iluminacion", label: "Iluminación" },
  { id: "cafeteria", label: "Cafetería" },
]

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("rounded-md px-2.5 py-1 text-sm", on ? "bg-brand text-brand-contrast" : "ring-1 ring-foreground/15 hover:bg-muted")}>
      {children}
    </button>
  )
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function VenueSheet({ venue, onClose }: { venue: VenueRec | null; onClose: () => void }) {
  const { state, dispatch } = useProto()
  const [v, setV] = useState<VenueRec>(
    () =>
      venue ?? {
        id: uid("v"),
        name: "",
        address: "",
        hours: "Lunes a domingo, 8:00 a 23:00",
        phone: "",
        services: ["baños"],
        mapsUrl: "",
        fields: [{ id: uid("f"), name: "Cancha 1", surface: "sintetico", modalities: ["7v7"], lights: true, roofed: false }],
      },
  )
  const setField = (id: string, patch: Partial<Field>) => setV((p) => ({ ...p, fields: p.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))
  // Una cancha con partidos programados no se puede borrar
  const used = new Set(state.matches.filter((m) => state.leagues.find((l) => l.id === m.leagueId)?.venueId === v.id).map((m) => m.field))
  const valid = v.name.trim().length >= 3 && v.address.trim().length >= 5 && v.fields.length > 0 && v.fields.every((f) => f.name.trim() && f.modalities.length)

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{venue ? "Editar sede" : "Nueva sede"}</SheetTitle>
          <SheetDescription>La ubicación se usa en el botón “Cómo llegar”.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="space-y-1.5">
            <Label htmlFor="v-name">Nombre</Label>
            <Input id="v-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v-addr">Dirección</Label>
            <Input id="v-addr" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value, mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(e.target.value)}` })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="v-hours">Horario</Label>
              <Input id="v-hours" value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-phone">Teléfono</Label>
              <Input id="v-phone" value={v.phone ?? ""} onChange={(e) => setV({ ...v, phone: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Servicios</Label>
            <div className="flex flex-wrap gap-1.5">
              {services.map((s) => (
                <Chip key={s.id} on={v.services.includes(s.id)} onClick={() => setV({ ...v, services: toggle(v.services, s.id) })}>
                  {s.label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Canchas ({v.fields.length})</Label>
              <Button size="sm" variant="outline" onClick={() => setV({ ...v, fields: [...v.fields, { id: uid("f"), name: `Cancha ${v.fields.length + 1}`, surface: "sintetico", modalities: ["7v7"], lights: true, roofed: false }] })}>
                <PlusIcon /> Agregar cancha
              </Button>
            </div>
            {v.fields.map((f) => (
              <div key={f.id} className="space-y-2 rounded-xl border p-3">
                <div className="flex items-center gap-2">
                  <Input aria-label="Nombre de la cancha" value={f.name} onChange={(e) => setField(f.id, { name: e.target.value })} />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${f.name}`}
                    disabled={used.has(f.name) || v.fields.length === 1}
                    title={used.has(f.name) ? "Tiene partidos programados" : undefined}
                    onClick={() => setV({ ...v, fields: v.fields.filter((x) => x.id !== f.id) })}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {surfaces.map((s) => (
                    <Chip key={s.id} on={f.surface === s.id} onClick={() => setField(f.id, { surface: s.id })}>
                      {s.label}
                    </Chip>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {modalities.map((m) => (
                    <Chip key={m} on={f.modalities.includes(m)} onClick={() => setField(f.id, { modalities: toggle(f.modalities, m) })}>
                      {m}
                    </Chip>
                  ))}
                </div>
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={f.lights} onCheckedChange={(c) => setField(f.id, { lights: !!c })} /> Iluminación
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={f.roofed} onCheckedChange={(c) => setField(f.id, { roofed: !!c })} /> Techada
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={!valid}
            onClick={() => {
              dispatch({ type: "saveVenue", venue: { ...v, name: v.name.trim(), address: v.address.trim() }, at: stamp(), who: whoName(state) })
              toast.success(venue ? "Sede actualizada" : "Sede dada de alta")
              onClose()
            }}
          >
            Guardar sede
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function BlockSheet({ venue, today, onClose }: { venue: VenueRec; today: string; onClose: () => void }) {
  const { state, dispatch } = useProto()
  const [field, setField] = useState(venue.fields[0]?.name ?? "")
  const [date, setDate] = useState(addDays(today, 1))
  const [reason, setReason] = useState("")
  const affected = state.matches.filter((m) => m.date === date && m.field === field && state.leagues.find((l) => l.id === m.leagueId)?.venueId === venue.id)
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Bloquear cancha</SheetTitle>
          <SheetDescription>Mantenimiento, eventos o días festivos. No se podrán programar partidos ahí ese día.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="flex flex-wrap gap-1.5">
            {venue.fields.map((f) => (
              <Chip key={f.id} on={field === f.name} onClick={() => setField(f.name)}>
                {f.name}
              </Chip>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bl-date">Fecha</Label>
            <Input id="bl-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="w-48" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bl-reason">Motivo</Label>
            <Input id="bl-reason" placeholder="Ej. Mantenimiento de iluminación" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {affected.length > 0 && <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">Hay {affected.length} {affected.length === 1 ? "partido" : "partidos"} en esa cancha ese día. Reprográmalos después de bloquear.</p>}
        </div>
        <SheetFooter>
          <Button
            disabled={reason.trim().length < 3 || !field}
            onClick={() => {
              dispatch({ type: "addBlock", block: { id: uid("b"), venueId: venue.id, field, date, reason: reason.trim() }, at: stamp(), who: whoName(state) })
              toast.success(`${field} bloqueada el ${formatDate(date, { day: "numeric", month: "long" })}`)
              onClose()
            }}
          >
            <BanIcon /> Bloquear
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export function VenuesScreen() {
  const { state, dispatch } = useProto()
  const today = useToday()
  const admin = state.role === "admin"
  const [venueId, setVenueId] = useState(state.venues[0]?.id ?? "")
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<VenueRec | null | "new">(null)
  const [blocking, setBlocking] = useState(false)
  if (!today) return null

  const venue = state.venues.find((v) => v.id === venueId) ?? state.venues[0]
  const header = (
    <ScreenHeader
      title="Sedes"
      description="Canchas, servicios y ocupación por día."
      actions={
        admin && (
          <Button onClick={() => setEditing("new")}>
            <PlusIcon /> Nueva sede
          </Button>
        )
      }
    />
  )
  if (!venue) {
    return (
      <>
        {header}
        <EmptyState icon={MapPinIcon} title="Aún no hay sedes" description="Da de alta el lugar donde se juega: dirección, canchas y servicios." action={admin && <Button onClick={() => setEditing("new")}>Nueva sede</Button>} />
        {editing && <VenueSheet venue={null} onClose={() => setEditing(null)} />}
      </>
    )
  }

  const date = addDays(today, offset)
  const leagues = state.leagues.filter((l) => l.venueId === venue.id)
  const fields = venue.fields.map((f) => f.name)
  const dayMatches = state.matches.filter((m) => m.date === date && leagues.some((l) => l.id === m.leagueId)).sort((a, b) => a.time.localeCompare(b.time) || a.field.localeCompare(b.field))
  const slots = [...new Set([...leagues.flatMap((l) => l.times), ...dayMatches.map((m) => m.time)])].sort()
  const dayBlocks = state.blocks.filter((b) => b.venueId === venue.id && b.date === date)
  const grid = fields.map((f) => slots.map((s) => (dayBlocks.some((b) => b.field === f) ? "bloqueo" : (dayMatches.find((m) => m.field === f && m.time === s)?.leagueId ?? null))))
  const legend = { ...Object.fromEntries(leagues.map((l) => [l.id, { name: l.name }])), ...(dayBlocks.length ? { bloqueo: { name: "Bloqueada" } } : {}) }
  const upcomingBlocks = state.blocks.filter((b) => b.venueId === venue.id && b.date >= today).sort((a, b) => a.date.localeCompare(b.date))

  return (
    <>
      {header}
      <div className="space-y-8">
        <div className="space-y-4">
          {state.venues.length > 1 && (
            <div role="radiogroup" aria-label="Sede" className="flex flex-wrap gap-2">
              {state.venues.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={v.id === venue.id} onClick={() => setVenueId(v.id)} className={cn("rounded-full px-3 py-1 text-sm", v.id === venue.id ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}>
                  {v.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <VenueCard venue={venue} />
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-extrabold">Canchas</h2>
                {admin && (
                  <Button size="sm" variant="outline" onClick={() => setEditing(venue)}>
                    <PencilIcon /> Editar sede
                  </Button>
                )}
              </div>
              <ul className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
                {venue.fields.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                    <span className="flex-1 font-medium">{f.name}</span>
                    <SurfaceBadge surface={f.surface} />
                    <span className="text-muted-foreground">{f.modalities.join(", ")}</span>
                    <span className="text-xs text-muted-foreground">{[f.lights && "Luz", f.roofed && "Techada"].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
              {admin && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold">Bloqueos</h3>
                    <Button size="sm" variant="ghost" onClick={() => setBlocking(true)}>
                      <BanIcon /> Bloquear cancha
                    </Button>
                  </div>
                  {upcomingBlocks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Sin bloqueos próximos.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {upcomingBlocks.map((b) => (
                        <li key={b.id} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                          <span className="flex-1">
                            <strong>{b.field}</strong>, {formatDate(b.date, { weekday: "short", day: "numeric", month: "short" })}: {b.reason}
                          </span>
                          <Button variant="ghost" size="icon-sm" aria-label="Quitar bloqueo" onClick={() => dispatch({ type: "removeBlock", id: b.id })}>
                            <Trash2Icon />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <Section title="Ocupación">
          <div role="radiogroup" aria-label="Día" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {Array.from({ length: 14 }, (_, d) => {
              const iso = addDays(today, d)
              const blocked = state.blocks.some((b) => b.venueId === venue.id && b.date === iso)
              return (
                <button key={d} type="button" role="radio" aria-checked={offset === d} onClick={() => setOffset(d)} className={cn("relative shrink-0 rounded-xl px-3 py-2 text-center text-sm", offset === d ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}>
                  <span className="block text-xs opacity-75">{d === 0 ? "Hoy" : formatDate(iso, { weekday: "short" })}</span>
                  <span className="font-display text-xl font-black">{formatDate(iso, { day: "numeric" })}</span>
                  {blocked && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-red-500" aria-label="Con bloqueo" />}
                </button>
              )
            })}
          </div>
          {dayBlocks.map((b) => (
            <p key={b.id} className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {b.field} bloqueada: {b.reason}
            </p>
          ))}
          {slots.length === 0 ? (
            <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Ninguna liga usa esta sede todavía.</p>
          ) : (
            <FieldOccupancy date={formatDate(date)} slots={slots} fields={fields} leagues={legend} grid={grid} />
          )}
          <MatchList matches={dayMatches} empty={<p className="text-sm text-muted-foreground">Este día no hay partidos en la sede.</p>} />
        </Section>
      </div>
      {editing && <VenueSheet venue={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {blocking && <BlockSheet venue={venue} today={today} onClose={() => setBlocking(false)} />}
    </>
  )
}
