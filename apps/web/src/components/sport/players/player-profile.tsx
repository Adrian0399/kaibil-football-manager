import { FootprintsIcon, PencilIcon, StarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Player } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { FormChips } from "@/components/sport/teams/form-chips"
import { PhotoFrame } from "@/components/sport/players/photo-frame"

function Stat({ value, label, highlight }: { value: number; label: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col items-start">
      <dt className="order-2 text-xs text-muted-foreground">{label}</dt>
      <dd
        className={
          highlight
            ? "font-display order-1 text-5xl leading-none font-black text-brand tabular-nums"
            : "font-display order-1 text-4xl leading-none font-bold tabular-nums"
        }
      >
        {value}
      </dd>
    </div>
  )
}

/** Perfil del jugador: portada con foto, dorsal, estadísticas y equipos en distintas ligas. */
export function PlayerProfile({ player, editable }: { player: Player; editable?: boolean }) {
  const main = player.teams[0]
  const { stats } = player

  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {/* Portada */}
      <header data-stack className="brand-slash [--stack-h:250px] flex flex-col gap-6 px-5 pt-6 pb-8 text-white sm:flex-row sm:items-end sm:px-8">
        <PhotoFrame name={player.name} number={player.number} photo={player.photo} team={main?.team} size="lg" className="self-center sm:self-auto" />
        <div className="flex-1 space-y-2">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-7xl leading-none font-black text-pop-ink tabular-nums">
              {player.number}
            </span>
            <div>
              <p className="text-sm text-white/70">{player.position}</p>
              {player.nickname && <p className="text-sm font-semibold text-white">“{player.nickname}”</p>}
            </div>
          </div>
          <h2 className="font-display text-4xl leading-[0.95] font-extrabold text-balance sm:text-5xl">
            {player.name}
          </h2>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/75">
            {player.age !== undefined && <span>{player.age} años</span>}
            {player.foot && (
              <span className="flex items-center gap-1">
                <FootprintsIcon className="size-3.5" /> Pierna {player.foot.toLowerCase()}
              </span>
            )}
            <span className="flex items-center gap-1">
              <StarIcon className="size-3.5 fill-pop-ink text-pop-ink" /> {stats.mvp} veces jugador del partido
            </span>
          </p>
        </div>
        {editable && (
          <Button size="sm" variant="secondary" className="absolute top-4 right-4">
            <PencilIcon /> Editar perfil
          </Button>
        )}
      </header>

      <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1.2fr_1fr]">
        {/* Estadísticas */}
        <section aria-labelledby="stats-title" className="space-y-4">
          <h3 id="stats-title" className="font-display text-2xl font-bold">
            Temporada actual
          </h3>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-6">
            <Stat value={stats.goles} label="Goles" highlight />
            <Stat value={stats.asistencias} label="Asistencias" />
            <Stat value={stats.pj} label="Partidos" />
            <Stat value={stats.amarillas} label="Amarillas" />
            <Stat value={stats.rojas} label="Rojas" />
            <Stat value={Number((stats.goles / stats.pj).toFixed(1))} label="Goles por partido" />
          </dl>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Últimos 5 partidos</p>
            <ul className="divide-y rounded-lg border">
              {player.lastMatches.map((m, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <FormChips form={[m.result]} />
                    vs {m.rival}
                  </span>
                  <span className="flex items-center gap-3">
                    {m.goals > 0 && <span className="text-muted-foreground">{"⚽".repeat(m.goals)}</span>}
                    <span className="font-display text-lg font-bold tabular-nums">{m.score}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Equipos */}
        <section aria-labelledby="teams-title" className="space-y-4">
          <h3 id="teams-title" className="font-display text-2xl font-bold">
            Mis equipos
          </h3>
          <ul className="space-y-3">
            {player.teams.map((t) => (
              <li
                key={t.team.id}
                className="relative flex items-center gap-3 overflow-hidden rounded-xl border p-3 pl-4"
              >
                <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: t.team.primary }} />
                <Crest initials={t.team.short} primary={t.team.primary} secondary={t.team.secondary} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{t.team.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.league}, {t.position.toLowerCase()}
                  </p>
                </div>
                <span className="font-display text-3xl font-black text-muted-foreground tabular-nums">
                  {t.number}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Un jugador puede estar en equipos de ligas distintas, pero solo en un equipo por liga.
          </p>
        </section>
      </div>
    </article>
  )
}
