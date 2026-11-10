import { MapPinIcon } from "lucide-react"
import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"

/** Próximo partido del usuario, con cuenta regresiva. Va en el inicio del jugador y del DT. */
export function NextMatchBanner({
  home,
  away,
  day,
  time,
  field,
  countdown,
}: {
  home: Team
  away: Team
  day: string
  time: string
  field: string
  countdown: { days: number; hours: number; minutes: number }
}) {
  const units = [
    { v: countdown.days, l: "días" },
    { v: countdown.hours, l: "horas" },
    { v: countdown.minutes, l: "min" },
  ]
  return (
    <section data-stack className="brand-slash rounded-2xl text-white [--slash-w:250px] [--stack-h:96px]">
      <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-6">
        <div className="flex items-center gap-3">
          <Crest initials={home.short} primary={home.primary} secondary={home.secondary} className="size-14" />
          <span className="font-display text-2xl font-black text-white/70">vs</span>
          <Crest initials={away.short} primary={away.primary} secondary={away.secondary} className="size-14" />
        </div>
        <div>
          <p className="text-sm text-white/75">Tu próximo partido</p>
          <p className="font-display text-3xl leading-none font-extrabold">
            {home.name} vs {away.name}
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm text-white/80">
            {day}, {time}. <MapPinIcon className="size-3.5" /> {field}
          </p>
        </div>
        <div className="flex gap-2">
          {units.map((u) => (
            <div key={u.l} className="w-16 rounded-lg bg-black/35 py-2 text-center">
              <span className="font-display block text-3xl leading-none font-black tabular-nums">{String(u.v).padStart(2, "0")}</span>
              <span className="text-[11px] text-white/70">{u.l}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
