import { cn } from "@/lib/utils"

type Props = {
  date: string
  slots: string[]
  fields: string[]
  leagues: Record<string, { name: string }>
  /** grid[cancha][horario] = id de liga o null si está libre */
  grid: (string | null)[][]
}

const leagueStyles = ["bg-brand text-brand-contrast", "bg-pop text-pop-contrast", "bg-foreground text-background"]

/** Ocupación de canchas por horario. Muestra qué liga usa cada cancha y los espacios libres. */
export function FieldOccupancy({ date, slots, fields, leagues, grid }: Props) {
  const ids = Object.keys(leagues)
  const used = grid.flat().filter(Boolean).length
  const total = fields.length * slots.length

  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-display text-2xl leading-none font-extrabold">{date}</h3>
          <p className="text-sm text-muted-foreground">
            {used} de {total} horarios ocupados
          </p>
        </div>
        <ul className="flex flex-wrap gap-3 text-xs">
          {ids.map((id, i) => (
            <li key={id} className="flex items-center gap-1.5">
              <span className={cn("size-3 rounded-sm", leagueStyles[i % leagueStyles.length])} />
              {leagues[id]?.name}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm border border-dashed border-muted-foreground" /> Libre
          </li>
        </ul>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-24" />
              {slots.map((s) => (
                <th key={s} className="font-display text-base font-bold tabular-nums">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map((f, fi) => (
              <tr key={f}>
                <th className="pr-2 text-left text-sm font-medium whitespace-nowrap">{f}</th>
                {slots.map((s, si) => {
                  const league = grid[fi]?.[si] ?? null
                  const li = league ? ids.indexOf(league) : -1
                  return (
                    <td key={s}>
                      <div
                        className={cn(
                          "flex h-10 items-center justify-center rounded-md text-xs font-semibold",
                          league
                            ? leagueStyles[li % leagueStyles.length]
                            : "border border-dashed border-muted-foreground/50 text-muted-foreground",
                        )}
                        title={league ? leagues[league]?.name : "Libre"}
                      >
                        {league === "bloqueo" ? "Bloqueada" : league ? "Partido" : "Libre"}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
