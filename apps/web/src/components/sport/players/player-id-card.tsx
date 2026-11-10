import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { PhotoFrame } from "./photo-frame"

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width="7" height="7" fill="currentColor" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="white" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="currentColor" />
    </g>
  )
}

/** Patrón tipo QR determinista solo para la maqueta. En producción se genera un QR real con el id del jugador. */
function FakeQr({ seed }: { seed: string }) {
  const n = 21
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const cells: [number, number][] = []
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
      if (finder) continue
      h = (h * 1103515245 + 12345) >>> 0
      if (h % 100 < 48) cells.push([x, y])
    }
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="size-24 rounded bg-white p-1 text-black" aria-label="Código QR del jugador">
      <rect x="-1" y="-1" width={n + 2} height={n + 2} fill="white" />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
      ))}
      <Finder x={0} y={0} />
      <Finder x={14} y={0} />
      <Finder x={0} y={14} />
    </svg>
  )
}

type Props = {
  name: string
  number: number
  team: Team
  league: string
  season: string
  playerId: string
  birthDate: string
}

/** Credencial digital del jugador. El árbitro escanea el QR para el pase de lista. */
export function PlayerIdCard({ name, number, team, league, season, playerId, birthDate }: Props) {
  return (
    <article className="w-full max-w-md overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <header className="flex items-center gap-3 bg-brand px-4 py-3 text-brand-contrast">
        <Crest initials={team.short} primary={team.primary} secondary={team.secondary} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="font-display truncate text-xl leading-none font-extrabold">{league}</p>
          <p className="text-xs opacity-80">Credencial de jugador, {season}</p>
        </div>
      </header>
      <div className="flex gap-4 p-4">
        <PhotoFrame name={name} number={number} team={team} size="sm" />
        <dl className="min-w-0 flex-1 space-y-1.5 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Nombre</dt>
            <dd className="font-semibold">{name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Equipo</dt>
            <dd>{team.name}</dd>
          </div>
          <div className="flex gap-4">
            <div>
              <dt className="text-xs text-muted-foreground">Dorsal</dt>
              <dd className="font-display text-xl leading-none font-black">{number}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Nacimiento</dt>
              <dd>{birthDate}</dd>
            </div>
          </div>
        </dl>
        <div className="hidden flex-col items-center gap-1 sm:flex">
          <FakeQr seed={playerId} />
          <span className="font-mono text-[10px] text-muted-foreground">{playerId}</span>
        </div>
      </div>
      <div className="flex justify-center border-t p-3 sm:hidden">
        <FakeQr seed={playerId} />
      </div>
    </article>
  )
}
