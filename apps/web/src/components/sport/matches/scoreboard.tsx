import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { MatchStatusBadge, type MatchStatus } from "./match-status-badge"

type Props = {
  home: Team
  away: Team
  homeGoals: number
  awayGoals: number
  status: MatchStatus
  clock: string
  period: string
  league: string
  field: string
}

/** Marcador grande para la página del partido en vivo. */
export function Scoreboard({ home, away, homeGoals, awayGoals, status, clock, period, league, field }: Props) {
  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2 text-sm">
        <span className="truncate text-muted-foreground">{league}</span>
        <MatchStatusBadge status={status} />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-6 sm:px-8">
        {[home, away].map((t, i) => (
          <div key={t.id} className={i === 0 ? "order-1 flex flex-col items-center gap-2 text-center" : "order-3 flex flex-col items-center gap-2 text-center"}>
            <Crest initials={t.short} primary={t.primary} secondary={t.secondary} title={t.name} className="size-16 sm:size-24" />
            <span className="font-display text-xl leading-none font-extrabold sm:text-3xl">{t.name}</span>
          </div>
        ))}
        <div className="order-2 flex flex-col items-center">
          <div className="font-display flex items-center text-7xl leading-none font-black tabular-nums sm:text-8xl">
            <span>{homeGoals}</span>
            <span className="px-2 text-muted-foreground/40">-</span>
            <span>{awayGoals}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-md bg-foreground px-3 py-1 text-background">
            <span className="font-display text-2xl leading-none font-bold tabular-nums">{clock}</span>
            <span className="text-xs opacity-75">{period}</span>
          </div>
        </div>
      </div>
      <p className="border-t bg-muted/40 py-2 text-center text-xs text-muted-foreground">{field}</p>
    </section>
  )
}
