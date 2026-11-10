import { CalendarDaysIcon, DownloadIcon, MapPinIcon, TrophyIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"

/** Marcas de la cancha (medio campo y áreas) dibujadas encima de las franjas de pasto. */
function PitchLines({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1000 400"
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
      aria-hidden
    >
      <g fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth="3">
        <rect x="20" y="20" width="960" height="360" />
        <line x1="500" y1="20" x2="500" y2="380" />
        <circle cx="500" cy="200" r="80" />
        <rect x="20" y="110" width="110" height="180" />
        <rect x="870" y="110" width="110" height="180" />
        <rect x="20" y="160" width="40" height="80" />
        <rect x="940" y="160" width="40" height="80" />
      </g>
      <circle cx="500" cy="200" r="5" fill="rgb(255 255 255 / 0.25)" />
    </svg>
  )
}

type HeroProps = {
  league: string
  season: string
  round: string
  match: { home: Team; away: Team; time: string; field: string }
}

/** Portada de la liga: nombre, jornada y partido destacado. */
export function LeagueHeroBanner({ league, season, round, match }: HeroProps) {
  return (
    <section className="pitch-stripes relative overflow-hidden rounded-2xl text-white">
      <PitchLines />
      <div className="relative grid gap-8 px-6 py-8 sm:px-10 sm:py-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div className="space-y-3">
          <p className="text-sm text-white/75">{season}</p>
          <h2 className="font-display text-6xl leading-[0.85] font-black text-balance sm:text-7xl lg:text-8xl">
            {league}
          </h2>
          <p className="font-display text-2xl font-bold text-pop-ink">{round}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button className="bg-pop-ink text-pop-ink-contrast hover:bg-pop-ink/90">
              <CalendarDaysIcon /> Ver calendario
            </Button>
            <Button variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
              Ver tabla
            </Button>
          </div>
        </div>

        <div className="rounded-xl bg-black/30 p-5 backdrop-blur-sm">
          <p className="mb-4 text-center text-sm text-white/75">Partido destacado</p>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
            <div className="flex flex-col items-center gap-2">
              <Crest initials={match.home.short} primary={match.home.primary} secondary={match.home.secondary} className="size-16 sm:size-20" />
              <span className="font-display text-xl leading-none font-bold">{match.home.name}</span>
            </div>
            <span className="font-display text-4xl font-black text-white/60">vs</span>
            <div className="flex flex-col items-center gap-2">
              <Crest initials={match.away.short} primary={match.away.primary} secondary={match.away.secondary} className="size-16 sm:size-20" />
              <span className="font-display text-xl leading-none font-bold">{match.away.name}</span>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-center gap-4 text-sm">
            <span className="font-display text-3xl font-black tabular-nums">{match.time}</span>
            <span className="flex items-center gap-1 text-white/80">
              <MapPinIcon className="size-4" /> {match.field}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Banner de inscripciones abiertas con cupos restantes. */
export function RegistrationBanner({
  season,
  taken,
  total,
  deadline,
}: {
  season: string
  taken: number
  total: number
  deadline: string
}) {
  const left = total - taken
  const pct = Math.round((taken / total) * 100)

  return (
    <section className="relative overflow-hidden rounded-2xl bg-brand text-brand-contrast">
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 hidden w-[40%] bg-pop sm:block"
        style={{ clipPath: "polygon(30% 0, 100% 0, 100% 100%, 0 100%)" }}
      />
      <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="space-y-2 sm:max-w-[58%] sm:flex-1">
          <h2 className="font-display text-4xl leading-[0.9] font-black text-balance sm:text-5xl">
            Inscripciones abiertas para el {season}
          </h2>
          <p className="opacity-85">Cierre de inscripciones: {deadline}</p>
          <div className="max-w-sm space-y-1.5 pt-1">
            <div className="h-2.5 overflow-hidden rounded-full bg-brand-deep/35">
              <div className="h-full rounded-full bg-brand-contrast" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm font-medium">
              {taken} de {total} equipos inscritos
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-3 sm:ml-auto sm:w-[24%] sm:items-center sm:text-center">
          <div className="sm:text-pop-contrast">
            <span className="font-display block text-8xl leading-[0.8] font-black tabular-nums">{left}</span>
            <span className="text-sm font-semibold">lugares disponibles</span>
          </div>
          <Button size="lg" className="bg-brand-deep text-white hover:bg-brand-deep/90">
            Inscribir equipo
          </Button>
        </div>
      </div>
    </section>
  )
}

type ResultShareProps = {
  league: string
  round: string
  home: Team
  away: Team
  homeGoals: number
  awayGoals: number
  scorers: { home: string[]; away: string[] }
}

/** Imagen cuadrada de resultado final para compartir en WhatsApp e Instagram. */
export function ResultShareCard({ league, round, home, away, homeGoals, awayGoals, scorers }: ResultShareProps) {
  return (
    <div className="w-full max-w-sm space-y-3">
      <div className="pitch-stripes relative aspect-square overflow-hidden rounded-2xl text-white">
        <PitchLines className="opacity-60" />
        <div className="absolute inset-x-0 top-0 h-2 bg-brand" />
        <div className="relative flex h-full flex-col p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">{league}</span>
            <span className="text-white/70">{round}</span>
          </div>

          <p className="font-display mt-4 text-center text-2xl font-black text-pop-ink">Resultado final</p>

          <div className="mt-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <Crest initials={home.short} primary={home.primary} secondary={home.secondary} className="mx-auto size-20" />
            <span className="font-display text-7xl leading-none font-black tabular-nums">
              {homeGoals}
              <span className="px-1 text-white/40">-</span>
              {awayGoals}
            </span>
            <Crest initials={away.short} primary={away.primary} secondary={away.secondary} className="mx-auto size-20" />
            <span className="font-display text-lg leading-tight font-bold">{home.name}</span>
            <span />
            <span className="font-display text-lg leading-tight font-bold">{away.name}</span>
          </div>

          <div className="mt-auto grid grid-cols-2 gap-4 pt-4 text-xs text-white/85">
            <ul className="space-y-0.5">
              {scorers.home.map((s) => (
                <li key={s}>⚽ {s}</li>
              ))}
            </ul>
            <ul className="space-y-0.5 text-right">
              {scorers.away.map((s) => (
                <li key={s}>{s} ⚽</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <Button variant="outline" className="w-full">
        <DownloadIcon /> Descargar imagen
      </Button>
    </div>
  )
}

/** Banner de campeón al cerrar la liguilla. */
export function ChampionBanner({ team, season, runnerUp, third }: { team: Team; season: string; runnerUp: string; third: string }) {
  return (
    <section data-stack className="brand-slash rounded-2xl text-white [--slash-w:230px] [--stack-h:150px]">
      <div className="flex flex-col items-center gap-6 px-6 py-8 sm:flex-row sm:gap-12 sm:px-10">
        <div className="relative">
          <Crest initials={team.short} primary={team.primary} secondary={team.secondary} className="size-32 sm:size-40" />
          <TrophyIcon className="absolute -top-3 -right-4 size-12 fill-pop-ink text-pop-ink drop-shadow" />
        </div>
        <div className="space-y-1 text-center sm:text-left">
          <p className="text-sm text-white/75">Campeón del {season}</p>
          <h2 className="font-display text-6xl leading-[0.85] font-black sm:text-7xl">{team.name}</h2>
          <p className="pt-2 text-sm text-white/80">
            Subcampeón: <strong className="text-white">{runnerUp}</strong>. Tercer lugar:{" "}
            <strong className="text-white">{third}</strong>.
          </p>
        </div>
      </div>
    </section>
  )
}
