import { FileTextIcon, PenLineIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Team } from "@/components/demo/data"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { CardIcon } from "./card-icon"

type Side = { team: Team; goals: number; scorers: string[]; yellow: string[]; red: string[]; signed: boolean }

type Props = {
  league: string
  round: string
  date: string
  field: string
  referee: string
  home: Side
  away: Side
  notes?: string
  /** Si existe, el botón firma la cédula */
  onSign?: () => void
  signed?: boolean
  /** Oculta el botón de firma (por ejemplo, para quien no es árbitro) */
  readOnly?: boolean
}

function Column({ side }: { side: Side }) {
  return (
    <div className="space-y-3">
      <TeamBadge team={side.team} size="md" />
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Goles</dt>
          <dd>{side.scorers.length ? side.scorers.join(", ") : "Sin goles"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Tarjetas</dt>
          <dd className="space-y-0.5">
            {side.yellow.map((p) => (
              <p key={p} className="flex items-center gap-1.5">
                <CardIcon color="amarilla" /> {p}
              </p>
            ))}
            {side.red.map((p) => (
              <p key={p} className="flex items-center gap-1.5">
                <CardIcon color="roja" /> {p}
              </p>
            ))}
            {!side.yellow.length && !side.red.length && <span>Sin tarjetas</span>}
          </dd>
        </div>
      </dl>
      <p className={side.signed ? "text-xs font-medium text-emerald-700 dark:text-emerald-400" : "text-xs text-muted-foreground"}>
        {side.signed ? "Capitán firmó" : "Falta firma del capitán"}
      </p>
    </div>
  )
}

/** Cédula arbitral: acta oficial del partido. */
export function MatchReport({ league, round, date, field, referee, home, away, notes, onSign, signed, readOnly }: Props) {
  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <header className="flex items-start justify-between gap-3 border-b p-4">
        <div className="flex items-start gap-3">
          <FileTextIcon className="mt-1 size-5 text-brand" />
          <div>
            <h3 className="font-display text-2xl leading-none font-extrabold">Cédula arbitral</h3>
            <p className="text-sm text-muted-foreground">
              {league}, {round}. {date}, {field}.
            </p>
          </div>
        </div>
        <span className="font-display text-4xl leading-none font-black tabular-nums">
          {home.goals}-{away.goals}
        </span>
      </header>
      <div className="grid gap-6 p-4 sm:grid-cols-2">
        <Column side={home} />
        <Column side={away} />
      </div>
      {notes && (
        <div className="mx-4 mb-4 rounded-lg bg-muted/60 p-3 text-sm">
          <p className="text-xs text-muted-foreground">Observaciones del árbitro</p>
          <p>{notes}</p>
        </div>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
        <p className="text-sm">
          Árbitro: <strong>{referee}</strong>
        </p>
        {signed ? (
          <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Cédula firmada y validada</span>
        ) : (
          !readOnly && (
            <Button size="sm" onClick={onSign}>
              <PenLineIcon /> Firmar y cerrar cédula
            </Button>
          )
        )}
      </footer>
    </article>
  )
}
