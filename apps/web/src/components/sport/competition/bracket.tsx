import { TrophyIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { BracketMatch } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"

function winner(m: BracketMatch): "home" | "away" | null {
  if (m.homeGoals === undefined || m.awayGoals === undefined) return null
  if (m.homeGoals !== m.awayGoals) return m.homeGoals > m.awayGoals ? "home" : "away"
  if (m.homePens !== undefined && m.awayPens !== undefined) return m.homePens > m.awayPens ? "home" : "away"
  return null
}

function TeamLine({ m, side }: { m: BracketMatch; side: "home" | "away" }) {
  const t = side === "home" ? m.home : m.away
  const seed = side === "home" ? m.homeSeed : m.awaySeed
  const goals = side === "home" ? m.homeGoals : m.awayGoals
  const pens = side === "home" ? m.homePens : m.awayPens
  const w = winner(m)
  const lost = w !== null && w !== side

  return (
    <div className={cn("flex items-center gap-2 px-2.5 py-1.5", lost && "text-muted-foreground")}>
      <span className="w-4 text-xs text-muted-foreground tabular-nums">{seed}</span>
      <Crest initials={t.short} primary={t.primary} secondary={t.secondary} className={cn("size-5", lost && "opacity-50")} />
      <span className={cn("flex-1 truncate text-sm", w === side && "font-semibold")}>{t.name}</span>
      {pens !== undefined && <span className="text-xs text-muted-foreground tabular-nums">({pens})</span>}
      <span className={cn("font-display w-5 text-right text-lg leading-none tabular-nums", w === side ? "font-black" : "font-semibold")}>
        {goals ?? ""}
      </span>
    </div>
  )
}

/** Cuadro de liguilla: cuartos, semifinales y final. Avanza el ganador; en empate, penales. */
export function Bracket({ rounds, champion }: { rounds: { round: string; matches: BracketMatch[] }[]; champion?: string }) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex min-w-[720px] gap-6">
        {rounds.map((r) => (
          <div key={r.round} className="flex flex-1 flex-col">
            <h4 className="font-display mb-3 text-xl font-bold">{r.round}</h4>
            <div className="flex flex-1 flex-col justify-around gap-4">
              {r.matches.map((m, i) => {
                const pending = winner(m) === null && m.homeGoals === undefined
                return (
                  <div
                    key={i}
                    className={cn(
                      "divide-y overflow-hidden rounded-lg bg-card ring-1 ring-foreground/10",
                      pending && "ring-2 ring-brand",
                    )}
                  >
                    <TeamLine m={m} side="home" />
                    <TeamLine m={m} side="away" />
                    {pending && <p className="bg-brand-soft px-2.5 py-1 text-xs font-medium">Sábado 28 de noviembre, 18:00</p>}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        <div className="flex w-40 flex-col items-center justify-center gap-2 text-center">
          <TrophyIcon className="size-14 fill-pop text-pop" />
          <p className="font-display text-xl font-bold">Campeón</p>
          <p className="text-sm text-muted-foreground">{champion ?? "Por definir"}</p>
        </div>
      </div>
    </div>
  )
}
