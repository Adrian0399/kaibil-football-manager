import { UserRoundIcon, UsersIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TeamSummary } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { FormChips } from "@/components/sport/teams/form-chips"

/** Card de equipo: franja con los colores del uniforme, escudo, posición y racha. */
export function TeamCard({ data, qualifyLimit = 8 }: { data: TeamSummary; qualifyLimit?: number }) {
  const { team } = data
  const qualifies = data.position <= qualifyLimit

  return (
    <article className="group relative overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {/* Franja de uniforme */}
      <div
        className="h-20"
        style={{
          background: `linear-gradient(115deg, ${team.primary} 0 62%, ${team.secondary} 62% 70%, ${team.primary} 70%)`,
        }}
      />
      <span
        aria-hidden
        className="font-display absolute top-1 right-3 text-7xl leading-none font-black text-white/25 tabular-nums"
      >
        {data.position}°
      </span>

      <div className="relative px-4 pb-4">
        <Crest
          initials={team.short}
          primary={team.primary}
          secondary={team.secondary}
          title={team.name}
          className="-mt-10 size-20 drop-shadow-md"
        />
        <h3 className="font-display mt-2 text-3xl leading-none font-extrabold">{team.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.league}, fútbol {data.modality.replace("v", " vs ")}
        </p>

        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-muted/60 p-3 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Posición</dt>
            <dd
              className={cn(
                "font-display text-3xl leading-tight font-black tabular-nums",
                qualifies && "text-brand",
              )}
            >
              {data.position}°
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Puntos</dt>
            <dd className="font-display text-3xl leading-tight font-black tabular-nums">{data.points}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Dif. goles</dt>
            <dd className="font-display text-3xl leading-tight font-black tabular-nums">
              {data.dg > 0 ? `+${data.dg}` : data.dg}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <FormChips form={data.form} />
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
              qualifies ? "bg-brand text-brand-contrast" : "bg-muted text-muted-foreground",
            )}
          >
            {qualifies ? "Clasifica" : "No clasifica"}
          </span>
        </div>

        <footer className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t pt-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <UserRoundIcon className="size-4" /> DT {data.coach}
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <UsersIcon className="size-4" /> {data.players} jugadores
          </span>
        </footer>
      </div>
    </article>
  )
}
