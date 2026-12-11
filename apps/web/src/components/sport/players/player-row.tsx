import { cn } from "@/lib/utils"
import { positionNames, type RosterPlayer } from "@/components/demo/data"
import { CardIcon } from "@/components/sport/matches/card-icon"
import { PlayerStatusBadge } from "./player-status"

function Initials({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-foreground ring-1 ring-brand/30">
      {initials}
    </span>
  )
}

/** Fila de jugador para planteles y listas. */
export function PlayerRow({ player, className }: { player: RosterPlayer; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 py-2.5", player.status === "suspendido" && "opacity-75", className)}>
      <span className="font-display w-8 text-right text-2xl leading-none font-black text-muted-foreground tabular-nums">
        {player.number}
      </span>
      <Initials name={player.name} />
      <div className="min-w-0 flex-1">
        {/* Nombre completo en hasta dos líneas: los nombres con dos apellidos no caben en una en celular */}
        <p className="flex items-center gap-1.5 font-medium">
          <span className="line-clamp-2 leading-tight">{player.name}</span>
          {player.captain && (
            <span className="rounded-sm bg-pop px-1 text-[10px] font-bold text-pop-contrast" title="Capitán">
              C
            </span>
          )}
        </p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">{positionNames[player.position]}</span>
          <PlayerStatusBadge status={player.status} />
        </div>
      </div>
      <div className="hidden items-center gap-3 text-sm tabular-nums sm:flex">
        <span title="Goles">⚽ {player.goals}</span>
        <span className="flex items-center gap-1" title="Amarillas">
          <CardIcon color="amarilla" /> {player.yellow}
        </span>
        <span className="flex items-center gap-1" title="Rojas">
          <CardIcon color="roja" /> {player.red}
        </span>
      </div>
    </div>
  )
}

/** Plantel agrupado por posición. */
export function RosterList({ players }: { players: RosterPlayer[] }) {
  const order = ["POR", "DEF", "MED", "DEL"] as const
  return (
    <div className="space-y-4">
      {order.map((pos) => {
        const group = players.filter((p) => p.position === pos)
        if (!group.length) return null
        return (
          <section key={pos}>
            <h4 className="font-display text-lg font-bold text-muted-foreground">
              {positionNames[pos]}s <span className="text-sm font-semibold">({group.length})</span>
            </h4>
            <div className="divide-y">
              {group.map((p) => (
                <PlayerRow key={p.id} player={p} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
