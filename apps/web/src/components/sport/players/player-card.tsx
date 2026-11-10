import { cn } from "@/lib/utils"
import { positionNames, type RosterPlayer, type Team } from "@/components/demo/data"
import { PhotoFrame } from "./photo-frame"
import { PlayerStatusBadge } from "./player-status"

/** Tarjeta compacta de jugador para cuadrículas de plantel. */
export function PlayerCard({ player, team, className }: { player: RosterPlayer; team: Team; className?: string }) {
  const [first, ...rest] = player.name.split(" ")
  return (
    <article className={cn("flex flex-col items-center gap-3 rounded-2xl bg-card p-4 pb-3 text-center ring-1 ring-foreground/10", className)}>
      <PhotoFrame name={player.name} number={player.number} team={team} size="sm" className="w-28" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{first}</p>
        <p className="font-display truncate text-2xl leading-none font-extrabold">{rest.join(" ")}</p>
      </div>
      <div className="flex w-full items-center justify-between border-t pt-2 text-xs">
        <span className="text-muted-foreground">{positionNames[player.position]}</span>
        <PlayerStatusBadge status={player.status} />
      </div>
    </article>
  )
}
