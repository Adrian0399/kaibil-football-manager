import { MapPinIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Crest } from "@/components/sport/brand/crest"
import type { Team } from "@/components/demo/data"

export type MatchCardProps = {
  home: Team
  away: Team
  homeGoals?: number
  awayGoals?: number
  status: "programado" | "en-vivo" | "finalizado"
  minute?: number
  time: string
  field: string
}

function Side({ team }: { team: Team }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <Crest initials={team.short} primary={team.primary} secondary={team.secondary} title={team.name} className="size-12" />
      <span className="font-display line-clamp-1 text-lg leading-none font-bold">{team.name}</span>
    </div>
  )
}

export function MatchCard(props: MatchCardProps) {
  const { home, away, homeGoals, awayGoals, status, minute, time, field } = props
  const live = status === "en-vivo"

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10",
        live && "ring-2 ring-brand",
      )}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-5 pb-4">
        <Side team={home} />
        <div className="flex flex-col items-center gap-1.5">
          {status === "programado" ? (
            <span className="font-display text-3xl font-black tabular-nums">{time}</span>
          ) : (
            <span className="font-display text-5xl leading-none font-black tabular-nums">
              {homeGoals}
              <span className="px-0.5 text-muted-foreground/50">-</span>
              {awayGoals}
            </span>
          )}
          {live && (
            <span className="flex items-center gap-1.5 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-contrast">
              <span className="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" />
              En vivo {minute}&apos;
            </span>
          )}
          {status === "finalizado" && <span className="text-xs font-medium text-muted-foreground">Final</span>}
          {status === "programado" && <span className="text-xs text-muted-foreground">Por jugar</span>}
        </div>
        <Side team={away} />
      </div>
      <footer className="flex items-center justify-center gap-1 border-t bg-muted/40 py-2 text-xs text-muted-foreground">
        <MapPinIcon className="size-3.5" />
        {field}
      </footer>
    </article>
  )
}
