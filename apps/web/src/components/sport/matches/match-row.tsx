import { ChevronRightIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Team } from "@/components/demo/data"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { MatchStatusBadge, type MatchStatus } from "./match-status-badge"

type Props = {
  home: Team
  away: Team
  homeGoals?: number
  awayGoals?: number
  status: MatchStatus
  minute?: number
  time: string
  field: string
}

/** Fila compacta de partido para listas de jornada y resultados. */
export function MatchRow({ home, away, homeGoals, awayGoals, status, minute, time, field }: Props) {
  const showScore = homeGoals !== undefined && awayGoals !== undefined
  const homeWon = showScore && homeGoals > awayGoals
  const awayWon = showScore && awayGoals > homeGoals

  return (
    <div className="group flex items-center gap-3 px-3 py-3 hover:bg-muted/50">
      <div className="w-16 shrink-0 text-center">
        <p className="font-display text-lg leading-none font-bold tabular-nums">{time}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{field}</p>
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        {[
          { t: home, g: homeGoals, won: homeWon, lost: awayWon },
          { t: away, g: awayGoals, won: awayWon, lost: homeWon },
        ].map(({ t, g, won, lost }) => (
          <div key={t.id} className="flex items-center justify-between gap-2">
            <TeamBadge team={t} size="sm" className={cn(lost && "text-muted-foreground")} />
            {showScore && (
              <span className={cn("font-display text-xl leading-none tabular-nums", won ? "font-black" : lost ? "font-semibold text-muted-foreground" : "font-bold")}>
                {g}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="flex w-24 shrink-0 flex-col items-end gap-1">
        <MatchStatusBadge status={status} minute={minute} />
      </div>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </div>
  )
}
