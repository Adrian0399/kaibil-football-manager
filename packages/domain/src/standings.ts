export type MatchResult = {
  round: number
  home: string
  away: string
  homeGoals: number
  awayGoals: number
  /** Penales en empate (solo cuentan si la liga da punto extra) */
  homePens?: number
  awayPens?: number
}

export type PointsConfig = {
  win: number
  draw: number
  loss: number
  /** Punto extra al ganador de penales tras empate (común en fútbol 7) */
  shootoutBonus?: number
}

export const DEFAULT_POINTS: PointsConfig = { win: 3, draw: 1, loss: 0 }

export type Outcome = "G" | "E" | "P"

export type StandingRow = {
  teamId: string
  pj: number
  pg: number
  pe: number
  pp: number
  gf: number
  gc: number
  dg: number
  pts: number
  /** Últimos 5 resultados, el más reciente al final */
  form: Outcome[]
}

/**
 * Calcula la tabla de posiciones a partir de los resultados.
 * Desempate: puntos, diferencia de goles, goles a favor, enfrentamiento directo (puntos), orden alfabético del id.
 * Es una función pura: se puede recalcular completa cada vez que cambia un resultado.
 */
export function computeStandings(
  teamIds: string[],
  results: MatchResult[],
  points: PointsConfig = DEFAULT_POINTS,
  upToRound = Number.POSITIVE_INFINITY,
): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teamIds.map((id) => [id, { teamId: id, pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, dg: 0, pts: 0, form: [] }]),
  )
  const played = results.filter((r) => r.round <= upToRound).sort((a, b) => a.round - b.round)

  for (const m of played) {
    const h = rows.get(m.home)
    const a = rows.get(m.away)
    if (!h || !a) continue
    h.pj++
    a.pj++
    h.gf += m.homeGoals
    h.gc += m.awayGoals
    a.gf += m.awayGoals
    a.gc += m.homeGoals
    if (m.homeGoals > m.awayGoals) {
      h.pg++, a.pp++
      h.pts += points.win
      a.pts += points.loss
      h.form.push("G"), a.form.push("P")
    } else if (m.homeGoals < m.awayGoals) {
      a.pg++, h.pp++
      a.pts += points.win
      h.pts += points.loss
      a.form.push("G"), h.form.push("P")
    } else {
      h.pe++, a.pe++
      h.pts += points.draw
      a.pts += points.draw
      h.form.push("E"), a.form.push("E")
      if (points.shootoutBonus && m.homePens !== undefined && m.awayPens !== undefined) {
        if (m.homePens > m.awayPens) h.pts += points.shootoutBonus
        else if (m.awayPens > m.homePens) a.pts += points.shootoutBonus
      }
    }
  }

  const list = [...rows.values()].map((r) => ({ ...r, dg: r.gf - r.gc, form: r.form.slice(-5) }))

  const headToHead = (x: string, y: string) => {
    let px = 0
    let py = 0
    for (const m of played) {
      const isXY = m.home === x && m.away === y
      const isYX = m.home === y && m.away === x
      if (!isXY && !isYX) continue
      const gx = isXY ? m.homeGoals : m.awayGoals
      const gy = isXY ? m.awayGoals : m.homeGoals
      if (gx > gy) px += points.win
      else if (gy > gx) py += points.win
      else (px += points.draw), (py += points.draw)
    }
    return py - px
  }

  return list.sort(
    (a, b) =>
      b.pts - a.pts ||
      b.dg - a.dg ||
      b.gf - a.gf ||
      headToHead(a.teamId, b.teamId) ||
      a.teamId.localeCompare(b.teamId),
  )
}

/**
 * Cruces de liguilla por siembra: 1 vs N, 2 vs N-1…
 * Devuelve pares [mejor sembrado, peor sembrado].
 */
export function playoffSeeds(standings: StandingRow[], qualified: number): [StandingRow, StandingRow][] {
  const top = standings.slice(0, qualified)
  const pairs: [StandingRow, StandingRow][] = []
  for (let i = 0; i < qualified / 2; i++) {
    const hi = top[i]
    const lo = top[qualified - 1 - i]
    if (hi && lo) pairs.push([hi, lo])
  }
  // Orden de cuadro: 1v8, 4v5, 2v7, 3v6 para que 1 y 2 solo se crucen en la final
  if (pairs.length === 4) return [pairs[0]!, pairs[3]!, pairs[1]!, pairs[2]!]
  return pairs
}
