import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { PhotoFrame } from "@/components/sport/players/photo-frame"

type Scorer = { name: string; team: Team; goals: number; pj: number }

/** Tabla de goleo: el líder destacado con foto, el resto en lista. */
export function TopScorers({ scorers, title = "Tabla de goleo" }: { scorers: Scorer[]; title?: string }) {
  const [leader, ...rest] = scorers
  if (!leader) return null

  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <div className="brand-slash [--slash-w:170px] flex items-end gap-4 px-5 pt-5 text-white">
        <PhotoFrame name={leader.name} team={leader.team} size="sm" />
        <div className="flex-1 pb-5">
          <h3 className="text-sm text-white/70">{title}</h3>
          <p className="font-display text-3xl leading-none font-extrabold">{leader.name}</p>
          <p className="text-sm text-white/70">{leader.team.name}</p>
        </div>
        <div className="pb-4 text-right">
          <span className="font-display block text-7xl leading-none font-black text-pop-ink tabular-nums">
            {leader.goals}
          </span>
          <span className="text-xs text-white/70">goles</span>
        </div>
      </div>
      <ol start={2} className="divide-y">
        {rest.map((s, i) => (
          <li key={s.name} className="flex items-center gap-3 px-5 py-2.5">
            <span className="font-display w-6 text-xl font-bold text-muted-foreground tabular-nums">{i + 2}</span>
            <Crest initials={s.team.short} primary={s.team.primary} secondary={s.team.secondary} className="size-8" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.name}</p>
              <p className="truncate text-xs text-muted-foreground">{s.team.name}</p>
            </div>
            <span className="font-display text-3xl font-black tabular-nums">{s.goals}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
