"use client"

import { useRef, useState } from "react"
import { BanIcon, ImagePlusIcon, MapPinIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { SurfaceBadge } from "@/components/sport/brand/badges"
import { FieldOccupancy } from "@/components/sport/venues/field-occupancy"
import { VenueCard } from "@/components/sport/venues/venue-card"
import { api, fileUrl, upload } from "@/lib/api/client"
import { useAct, useApi, useSession } from "@/lib/api/hooks"
import type { Block, Field, Occupancy, Venue } from "@/lib/api/types"
import { Chips, Empty, formatDate, Section, useToday } from "./common"
import { Query, ScreenHeader } from "./shell"

const surfaces = [
  { id: "sintetico", label: "Sintético" },
  { id: "natural", label: "Natural" },
  { id: "cemento", label: "Cemento" },
  { id: "duela", label: "Duela" },
] as const
const modalities = ["5v5", "6v6", "7v7", "9v9", "11v11"]
const services = [
  { id: "estacionamiento", label: "Estacionamiento" },
  { id: "vestidores", label: "Vestidores" },
  { id: "baños", label: "Baños" },
  { id: "iluminacion", label: "Iluminación" },
  { id: "cafeteria", label: "Cafetería" },
]
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("rounded-md px-2.5 py-1 text-sm", on ? "bg-brand text-brand-contrast" : "ring-1 ring-foreground/15 hover:bg-muted")}>
      {children}
    </button>
  )
}

const inv = [["venues"], ["occupancy"], ["blocks"]]

function VenueSheet({ venue, onClose }: { venue: Venue | null; onClose: () => void }) {
  const act = useAct()
  const [v, setV] = useState({ name: venue?.name ?? "", address: venue?.address ?? "", phone: venue?.phone ?? "", hours: venue?.hours ?? "Lunes a domingo, 8:00 a 23:00", services: venue?.services ?? ["baños"], lat: venue?.lat?.toString() ?? "", lng: venue?.lng?.toString() ?? "" })
  const [fields, setFields] = useState<Record<string, string>>({})
  const body = { name: v.name, address: v.address, phone: v.phone || null, hours: v.hours, services: v.services, lat: v.lat ? Number(v.lat) : null, lng: v.lng ? Number(v.lng) : null }
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{venue ? "Editar sede" : "Nueva sede"}</SheetTitle>
          <SheetDescription>La ubicación se usa en el botón “Cómo llegar”. Las canchas se agregan después de guardar.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="space-y-1.5">
            <Label htmlFor="v-name">Nombre</Label>
            <Input id="v-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-invalid={!!fields.name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v-addr">Dirección</Label>
            <Input id="v-addr" value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="v-lat">Latitud</Label>
              <Input id="v-lat" inputMode="decimal" placeholder="25.6866" value={v.lat} onChange={(e) => setV({ ...v, lat: e.target.value })} aria-invalid={!!fields.lat} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-lng">Longitud</Label>
              <Input id="v-lng" inputMode="decimal" placeholder="-100.3161" value={v.lng} onChange={(e) => setV({ ...v, lng: e.target.value })} aria-invalid={!!fields.lng} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">En Google Maps: clic derecho sobre la cancha y copia las coordenadas.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="v-hours">Horario</Label>
              <Input id="v-hours" value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-phone">Teléfono</Label>
              <Input id="v-phone" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} aria-invalid={!!fields.phone} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Servicios</Label>
            <div className="flex flex-wrap gap-1.5">
              {services.map((s) => (
                <Pill key={s.id} on={v.services.includes(s.id)} onClick={() => setV({ ...v, services: toggle(v.services, s.id) })}>
                  {s.label}
                </Pill>
              ))}
            </div>
          </div>
        </div>
        <SheetFooter>
          <Button
            disabled={v.name.trim().length < 3 || v.address.trim().length < 5}
            onClick={async () => {
              const ok = await act(() => (venue ? api(`/venues/${venue.id}`, { method: "PATCH", body }) : api("/venues", { body })), { success: venue ? "Sede actualizada" : "Sede dada de alta", invalidate: inv, onFields: setFields })
              if (ok) onClose()
            }}
          >
            Guardar sede
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function FieldSheet({ venueId, field, onClose }: { venueId: string; field: Field | null; onClose: () => void }) {
  const act = useAct()
  const [f, setF] = useState({ name: field?.name ?? "", surface: field?.surface ?? ("sintetico" as Field["surface"]), modalities: field?.modalities ?? ["7v7"], lights: field?.lights ?? true, roofed: field?.roofed ?? false, active: field?.active ?? true })
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{field ? `Editar ${field.name}` : "Nueva cancha"}</SheetTitle>
          <SheetDescription>Solo se programan partidos de las modalidades que admite.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="space-y-1.5">
            <Label htmlFor="f-name">Nombre</Label>
            <Input id="f-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {surfaces.map((s) => (
              <Pill key={s.id} on={f.surface === s.id} onClick={() => setF({ ...f, surface: s.id })}>
                {s.label}
              </Pill>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {modalities.map((m) => (
              <Pill key={m} on={f.modalities.includes(m)} onClick={() => setF({ ...f, modalities: toggle(f.modalities, m) })}>
                {m}
              </Pill>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <Checkbox checked={f.lights} onCheckedChange={(c) => setF({ ...f, lights: !!c })} /> Iluminación
            </label>
            <label className="flex items-center gap-1.5">
              <Checkbox checked={f.roofed} onCheckedChange={(c) => setF({ ...f, roofed: !!c })} /> Techada
            </label>
            {field && (
              <label className="flex items-center gap-1.5">
                <Checkbox checked={f.active} onCheckedChange={(c) => setF({ ...f, active: !!c })} /> Activa
              </label>
            )}
          </div>
        </div>
        <SheetFooter>
          {field && (
            <Button variant="ghost" onClick={async () => (await act(() => api(`/fields/${field.id}`, { method: "DELETE" }), { success: "Cancha borrada", invalidate: inv })) !== undefined && onClose()}>
              <Trash2Icon /> Borrar
            </Button>
          )}
          <Button disabled={!f.name.trim() || !f.modalities.length} onClick={async () => (await act(() => (field ? api(`/fields/${field.id}`, { method: "PATCH", body: f }) : api(`/venues/${venueId}/fields`, { body: f })), { success: "Cancha guardada", invalidate: inv })) && onClose()}>
            Guardar cancha
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function BlockSheet({ venue, today, onClose }: { venue: Venue; today: string; onClose: () => void }) {
  const act = useAct()
  const [fieldId, setFieldId] = useState(venue.fields[0]?.id ?? "")
  const [date, setDate] = useState(addDays(today, 1))
  const [reason, setReason] = useState("")
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Bloquear cancha</SheetTitle>
          <SheetDescription>Mantenimiento, eventos o festivos. No se programan partidos ahí ese día.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div className="flex flex-wrap gap-1.5">
            {venue.fields.map((f) => (
              <Pill key={f.id} on={fieldId === f.id} onClick={() => setFieldId(f.id)}>
                {f.name}
              </Pill>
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
        </div>
        <SheetFooter>
          <Button
            disabled={reason.trim().length < 3 || !fieldId}
            onClick={async () => {
              const r = await act(() => api<{ affectedMatchIds: string[] }>(`/fields/${fieldId}/blocks`, { body: { date, reason } }), { invalidate: inv })
              if (r) {
                if (r.affectedMatchIds.length) toast(`Cancha bloqueada. Hay ${r.affectedMatchIds.length} partido(s) ese día en esa cancha: reprográmalos desde el partido.`)
                onClose()
              }
            }}
          >
            <BanIcon /> Bloquear
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function Gallery({ venue }: { venue: Venue }) {
  const act = useAct()
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Fotos</h3>
        <Button size="sm" variant="ghost" onClick={() => ref.current?.click()}>
          <ImagePlusIcon /> Agregar
        </Button>
        <input
          ref={ref}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            await act(async () => {
              const up = await upload("/files?purpose=sede", f, f.name)
              await api(`/venues/${venue.id}/photos`, { body: { fileId: up.id } })
            }, { success: "Foto agregada", invalidate: inv })
          }}
        />
      </div>
      {venue.photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {venue.photos.map((p) => (
            <div key={p} className="group relative aspect-video overflow-hidden rounded-lg bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
              <img src={fileUrl(p)} alt="" className="size-full object-cover" />
              <button type="button" aria-label="Quitar foto" className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => act(() => api(`/venues/${venue.id}/photos/${p.split("/").pop()}`, { method: "DELETE" }), { invalidate: inv })}>
                <Trash2Icon className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sin fotos.</p>
      )}
    </div>
  )
}

export function VenuesScreen() {
  const { role } = useSession()
  const act = useAct()
  const today = useToday()
  const admin = role === "admin"
  const q = useApi<Venue[]>(["venues"], "/venues")
  const [venueId, setVenueId] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<Venue | null | "new">(null)
  const [fieldEdit, setFieldEdit] = useState<Field | null | "new">(null)
  const [blocking, setBlocking] = useState(false)
  const venue = q.data?.find((v) => v.id === venueId) ?? q.data?.[0]
  const date = today ? addDays(today, offset) : ""
  const occ = useApi<Occupancy>(["occupancy", venue?.id, date], venue && date ? `/venues/${venue.id}/occupancy?date=${date}` : null)
  const blocks = useApi<Block[]>(["blocks", venue?.id, today], venue && today ? `/venues/${venue.id}/blocks?from=${today}&to=${addDays(today, 90)}` : null)

  return (
    <>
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
      <Query q={q}>
        {(venues) =>
          !venue ? (
            <EmptyState icon={MapPinIcon} title="Aún no hay sedes" description="Da de alta el lugar donde se juega: dirección, canchas y servicios." />
          ) : (
            <div className="space-y-8">
              {venues.length > 1 && <Chips options={venues.map((v) => ({ id: v.id, label: v.name }))} value={venue.id} onChange={setVenueId} label="Sede" />}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-4">
                  <VenueCard venue={{ id: venue.id, name: venue.name, address: venue.address, hours: venue.hours, services: venue.services as never, mapsUrl: venue.mapsUrl, fields: venue.fields.map((f) => ({ id: f.id, name: f.name, surface: f.surface, modalities: f.modalities, lights: f.lights, roofed: f.roofed })) }} />
                  {admin && <Gallery venue={venue} />}
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-extrabold">Canchas</h2>
                    {admin && (
                      <span className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => setEditing(venue)}>
                          <PencilIcon /> Editar sede
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setFieldEdit("new")}>
                          <PlusIcon /> Cancha
                        </Button>
                      </span>
                    )}
                  </div>
                  <ul className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
                    {venue.fields.map((f) => (
                      <li key={f.id} className={cn("flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm", !f.active && "opacity-50")}>
                        <span className="flex-1 font-medium">{f.name}</span>
                        <SurfaceBadge surface={f.surface} />
                        <span className="text-muted-foreground">{f.modalities.join(", ")}</span>
                        {admin && (
                          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${f.name}`} onClick={() => setFieldEdit(f)}>
                            <PencilIcon />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {admin && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">Bloqueos próximos</h3>
                        <Button size="sm" variant="ghost" onClick={() => setBlocking(true)}>
                          <BanIcon /> Bloquear cancha
                        </Button>
                      </div>
                      {(blocks.data ?? []).length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin bloqueos próximos.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {blocks.data!.map((b) => (
                            <li key={b.id} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                              <span className="flex-1">
                                <strong>{b.field}</strong>, {formatDate(b.date, { weekday: "short", day: "numeric", month: "short" })}: {b.reason}
                              </span>
                              <Button variant="ghost" size="icon-sm" aria-label="Quitar bloqueo" onClick={() => act(() => api(`/blocks/${b.id}`, { method: "DELETE" }), { invalidate: inv })}>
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

              <Section title="Ocupación">
                <div role="radiogroup" aria-label="Día" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                  {Array.from({ length: 14 }, (_, d) => {
                    const iso = today ? addDays(today, d) : ""
                    return (
                      <button key={d} type="button" role="radio" aria-checked={offset === d} onClick={() => setOffset(d)} className={cn("shrink-0 rounded-xl px-3 py-2 text-center text-sm", offset === d ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}>
                        <span className="block text-xs opacity-75">{d === 0 ? "Hoy" : formatDate(iso, { weekday: "short" })}</span>
                        <span className="font-display text-xl font-black">{formatDate(iso, { day: "numeric" })}</span>
                      </button>
                    )
                  })}
                </div>
                {occ.data &&
                  (() => {
                    const o = occ.data
                    const slots = [...new Set(o.matches.map((m) => m.time))].sort()
                    if (!slots.length && !o.blocks.length) return <Empty>Este día no hay partidos ni bloqueos en la sede.</Empty>
                    const leagues = Object.fromEntries([...o.matches.map((m) => [m.leagueId, { name: m.league }]), ...(o.blocks.length ? [["bloqueo", { name: "Bloqueada" }]] : [])])
                    const grid = o.fields.map((f) => (slots.length ? slots : ["—"]).map((t) => (o.blocks.some((b) => b.fieldId === f.id) ? "bloqueo" : (o.matches.find((m) => m.fieldId === f.id && m.time === t)?.leagueId ?? null))))
                    return <FieldOccupancy date={formatDate(date)} slots={slots.length ? slots : ["Todo el día"]} fields={o.fields.map((f) => f.name)} leagues={leagues} grid={grid} />
                  })()}
              </Section>
            </div>
          )
        }
      </Query>
      {editing && <VenueSheet venue={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {fieldEdit && venue && <FieldSheet venueId={venue.id} field={fieldEdit === "new" ? null : fieldEdit} onClose={() => setFieldEdit(null)} />}
      {blocking && venue && today && <BlockSheet venue={venue} today={today} onClose={() => setBlocking(false)} />}
    </>
  )
}
