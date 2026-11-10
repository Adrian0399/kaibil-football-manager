import { CarIcon, ClockIcon, CoffeeIcon, LampFloorIcon, MapPinIcon, NavigationIcon, ShowerHeadIcon, ToiletIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Venue } from "@/components/demo/data"

const serviceIcons = {
  estacionamiento: { icon: CarIcon, label: "Estacionamiento" },
  vestidores: { icon: ShowerHeadIcon, label: "Vestidores" },
  baños: { icon: ToiletIcon, label: "Baños" },
  iluminacion: { icon: LampFloorIcon, label: "Iluminación nocturna" },
  cafeteria: { icon: CoffeeIcon, label: "Cafetería" },
}

/** Sede: foto o mapa, dirección, horario, servicios y botón para llegar. */
export function VenueCard({ venue }: { venue: Venue }) {
  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {/* Espacio para foto o mapa. Aquí: plano esquemático de las canchas */}
      <div className="pitch-stripes relative h-40">
        <div className="absolute inset-0 grid gap-2 p-4" style={{ gridTemplateColumns: `repeat(${Math.min(venue.fields.length, 4)}, 1fr)` }}>
          {venue.fields.map((f) => (
            <div key={f.id} className="flex items-end justify-center rounded border-2 border-white/40 pb-1">
              <span className="text-[11px] font-medium text-white/85">{f.name}</span>
            </div>
          ))}
        </div>
        <span className="font-display absolute top-3 right-3 rounded-md bg-black/50 px-2 py-0.5 text-sm font-bold text-white">
          {venue.fields.length} {venue.fields.length === 1 ? "cancha" : "canchas"}
        </span>
      </div>
      <div className="space-y-3 p-4">
        <h3 className="font-display text-2xl leading-none font-extrabold">{venue.name}</h3>
        <p className="flex gap-1.5 text-sm text-muted-foreground">
          <MapPinIcon className="mt-0.5 size-4 shrink-0" /> {venue.address}
        </p>
        <p className="flex gap-1.5 text-sm text-muted-foreground">
          <ClockIcon className="mt-0.5 size-4 shrink-0" /> {venue.hours}
        </p>
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <ul className="flex gap-1">
            {venue.services.map((s) => {
              const { icon: Icon, label } = serviceIcons[s]
              return (
                <li key={s}>
                  <Tooltip>
                    <TooltipTrigger
                      render={<span className="flex size-8 items-center justify-center rounded-md bg-muted" />}
                      aria-label={label}
                    >
                      <Icon className="size-4" />
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                </li>
              )
            })}
          </ul>
          <Button size="sm" render={<a href={venue.mapsUrl} target="_blank" rel="noreferrer" />} nativeButton={false}>
            <NavigationIcon /> Cómo llegar
          </Button>
        </div>
      </div>
    </article>
  )
}
