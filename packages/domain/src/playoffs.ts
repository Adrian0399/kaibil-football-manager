/**
 * Liguilla (ROADMAP 4.10 y decisión 3):
 * - Serie de partido único o al mejor de 3 (avanza quien gane 2).
 * - Un partido empatado se decide por penales, por shootouts o por la mejor posición en la tabla.
 */

export type SeriesFormat = "unico" | "mejor_de_3"
export type DrawTiebreak = "penales" | "shootout" | "posicion_tabla"

export type PlayoffConfig = {
  /** Equipos que clasifican: 2, 4, 8 o 16 (0 = sin liguilla, campeón el 1.º de la tabla) */
  qualified: 0 | 2 | 4 | 8 | 16
  series: SeriesFormat
  drawTiebreak: DrawTiebreak
  /** Partido por el tercer lugar */
  thirdPlace: boolean
  /** Mínimo de partidos asistidos (pase de lista) en fase regular para jugar la liguilla. 0 = sin mínimo. */
  minAttendance: number
}

export const DEFAULT_PLAYOFFS: PlayoffConfig = { qualified: 4, series: "unico", drawTiebreak: "posicion_tabla", thirdPlace: false, minAttendance: 0 }

export type SeriesGame = {
  homeId: string
  awayId: string
  homeGoals: number
  awayGoals: number
  /** Penales o shootouts tras el empate */
  homePens?: number
  awayPens?: number
}

export type SeriesState = {
  /** Ganador de la serie; `undefined` mientras no se decide */
  winner: string | undefined
  wins: Record<string, number>
  /** Partidos empatados que esperan el resultado de penales o shootouts */
  pendingTiebreak: number
  /** Se necesita jugar otro partido */
  needsAnotherGame: boolean
}

/**
 * Ganador de un partido de liguilla. `undefined` si quedó empatado y:
 * - el desempate es por penales/shootouts y aún no se capturan, o
 * - el desempate es por tabla (el empate no le da el partido a nadie; la serie decide).
 */
export function gameWinner(g: SeriesGame, tiebreak: DrawTiebreak): string | undefined {
  if (g.homeGoals !== g.awayGoals) return g.homeGoals > g.awayGoals ? g.homeId : g.awayId
  if (tiebreak === "posicion_tabla") return undefined
  if (g.homePens === undefined || g.awayPens === undefined || g.homePens === g.awayPens) return undefined
  return g.homePens > g.awayPens ? g.homeId : g.awayId
}

/**
 * Estado de una serie entre `better` (mejor sembrado) y `worse`.
 * Con desempate por tabla, si la serie termina igualada en victorias avanza `better`.
 */
export function resolveSeries(games: SeriesGame[], better: string, worse: string, config: Pick<PlayoffConfig, "series" | "drawTiebreak">): SeriesState {
  const wins: Record<string, number> = { [better]: 0, [worse]: 0 }
  let pendingTiebreak = 0
  const toWin = config.series === "mejor_de_3" ? 2 : 1
  const maxGames = config.series === "mejor_de_3" ? 3 : 1

  for (const g of games.slice(0, maxGames)) {
    const w = gameWinner(g, config.drawTiebreak)
    if (w) wins[w] = (wins[w] ?? 0) + 1
    else if (config.drawTiebreak !== "posicion_tabla") pendingTiebreak++
    if ((wins[better] ?? 0) >= toWin) return { winner: better, wins, pendingTiebreak, needsAnotherGame: false }
    if ((wins[worse] ?? 0) >= toWin) return { winner: worse, wins, pendingTiebreak, needsAnotherGame: false }
  }

  const played = Math.min(games.length, maxGames)
  if (pendingTiebreak > 0) return { winner: undefined, wins, pendingTiebreak, needsAnotherGame: false }
  if (played >= maxGames) {
    // Solo pasa con desempate por tabla: serie igualada → mejor sembrado
    const winner = (wins[worse] ?? 0) > (wins[better] ?? 0) ? worse : better
    return { winner, wins, pendingTiebreak, needsAnotherGame: false }
  }
  return { winner: undefined, wins, pendingTiebreak, needsAnotherGame: true }
}

/** Siguiente ronda: los ganadores en orden de cuadro se enfrentan de dos en dos. */
export function nextRoundPairs(winners: string[], seedOf: (teamId: string) => number): [string, string][] {
  const pairs: [string, string][] = []
  for (let i = 0; i + 1 < winners.length; i += 2) {
    const a = winners[i]!
    const b = winners[i + 1]!
    pairs.push(seedOf(a) <= seedOf(b) ? [a, b] : [b, a])
  }
  return pairs
}

/** Nombre de la ronda según cuántos equipos quedan. */
export function roundName(teamsLeft: number) {
  return teamsLeft === 2 ? "Final" : teamsLeft === 4 ? "Semifinales" : teamsLeft === 8 ? "Cuartos de final" : teamsLeft === 16 ? "Octavos de final" : `Ronda de ${teamsLeft}`
}

/** ¿El jugador puede jugar la liguilla? */
export function playoffEligible(attendedRegularGames: number, minAttendance: number) {
  return attendedRegularGames >= minAttendance
}

/** Partidos de fase regular a los que asistió cada jugador, a partir del pase de lista. */
export function attendanceByPlayer(checkIns: string[][]): Map<string, number> {
  const out = new Map<string, number>()
  for (const list of checkIns) for (const p of new Set(list)) out.set(p, (out.get(p) ?? 0) + 1)
  return out
}
