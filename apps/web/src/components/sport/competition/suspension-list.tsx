import type { Team } from "@/components/demo/data"
import { TeamBadge } from "@/components/sport/brand/team-badge"

type Suspension = { player: string; team: Team; reason: string; games: number; remaining: number }

/** Jugadores suspendidos para la próxima jornada. */
export function SuspensionList({ items }: { items: Suspension[] }) {
  return (
    <ul className="divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
      {items.map((s) => (
        <li key={s.player} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{s.player}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <TeamBadge team={s.team} size="sm" className="text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{s.reason}</span>
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl leading-none font-black text-red-600 tabular-nums dark:text-red-400">{s.remaining}</p>
            <p className="text-[11px] text-muted-foreground">
              {s.remaining === 1 ? "partido" : "partidos"} de {s.games}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
