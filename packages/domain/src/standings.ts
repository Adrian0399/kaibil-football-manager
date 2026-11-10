export type MatchResult = {
  round: number
  home: string
  away: string
  homeGoals: number
  awayGoals: number
  /** Penales tras empate (solo cuentan si la liga da punto extra) */
  homePens?: number
  awayPens?: number
}

export type PointsConfig = {
  win: number
  draw: number
  loss: number
  /** Punto extra al ganador de penales tras empate (común en fútbol 7) */
  shootoutBonus?: number
  /** Puntos por descansar en una jornada (número impar de equipos). 0 o ausente = no suma. */
  bye?: number
}

export const DEFAULT_POINTS: PointsConfig = { win: 3, draw: 1, loss: 0 }

/**
 * Criterios de desempate, en el orden que defina la temporada (los puntos siempre van primero).
 * - dg: diferencia de goles
 * - gf: goles a favor
 * - h2h: enfrentamiento directo (minitabla solo entre los equipos empatados: puntos, luego diferencia de goles)
 * - fairplay: menos puntos de disciplina (amarilla 1, roja 3…, los calcula quien llama)
 */
export type Tiebreaker = "dg" | "gf" | "h2h" | "fairplay"
export const DEFAULT_TIEBREAKERS: Tiebreaker[] = ["dg", "gf", "h2h"]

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

export type StandingsOptions = {
  tiebreakers?: Tiebreaker[]
  /** Ajustes manuales del administrador (p. ej. −3 por sanción), por equipo */
  adjustments?: Record<string, number>
  /** Puntos de fair play por equipo (menos es mejor) */
  fairPlay?: Record<string, number>
  /** Descansos (equipo que descansó en cada jornada), para `points.bye` */
  byes?: { round: number; teamId: string }[]
  /** Orden de sorteo, último criterio. Sin sorteo: orden por id (estable y determinista). */
  drawOrder?: string[]
}

function emptyRow(teamId: string): StandingRow {
  return { teamId, pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, dg: 0, pts: 0, form: [] }
}

function accumulate(rows: Map<string, StandingRow>, results: MatchResult[], points: PointsConfig, withForm: boolean) {
  for (const m of results) {
    const h = rows.get(m.home)
    const a = rows.get(m.away)
    if (!h || !a) continue
    h.pj++
    a.pj++
    h.gf += m.homeGoals
    h.gc += m.awayGoals
    a.gf += m.awayGoals
    a.gc += m.homeGoals
    if (m.homeGoals !== m.awayGoals) {
      const [w, l] = m.homeGoals > m.awayGoals ? [h, a] : [a, h]
      w.pg++
      l.pp++
      w.pts += points.win
      l.pts += points.loss
      if (withForm) w.form.push("G"), l.form.push("P")
    } else {
      h.pe++
      a.pe++
      h.pts += points.draw
      a.pts += points.draw
      if (withForm) h.form.push("E"), a.form.push("E")
      if (points.shootoutBonus && m.homePens !== undefined && m.awayPens !== undefined && m.homePens !== m.awayPens) {
        ;(m.homePens > m.awayPens ? h : a).pts += points.shootoutBonus
      }
    }
  }
  for (const r of rows.values()) r.dg = r.gf - r.gc
}

/**
 * Calcula la tabla de posiciones a partir de los resultados.
 * Función pura: se recalcula completa cada vez que cambia un resultado (idempotente, ROADMAP 10.2).
 */
export function computeStandings(
  teamIds: string[],
  results: MatchResult[],
  points: PointsConfig = DEFAULT_POINTS,
  upToRound = Number.POSITIVE_INFINITY,
  options: StandingsOptions = {},
): StandingRow[] {
  const tiebreakers = options.tiebreakers ?? DEFAULT_TIEBREAKERS
  const rows = new Map<string, StandingRow>(teamIds.map((id) => [id, emptyRow(id)]))
  const played = results.filter((r) => r.round <= upToRound).sort((a, b) => a.round - b.round)
  accumulate(rows, played, points, true)

  if (points.bye) {
    for (const b of options.byes ?? []) {
      const row = b.round <= upToRound ? rows.get(b.teamId) : undefined
      if (row) row.pts += points.bye
    }
  }
  for (const [teamId, adj] of Object.entries(options.adjustments ?? {})) {
    const row = rows.get(teamId)
    if (row) row.pts += adj
  }

  const list = [...rows.values()].map((r) => ({ ...r, form: r.form.slice(-5) }))
  const drawIndex = (id: string) => {
    const i = options.drawOrder?.indexOf(id) ?? -1
    return i === -1 ? Number.MAX_SAFE_INTEGER : i
  }
  const finalOrder = (a: StandingRow, b: StandingRow) => drawIndex(a.teamId) - drawIndex(b.teamId) || a.teamId.localeCompare(b.teamId)

  /** Ordena un grupo de equipos empatados aplicando los criterios a partir de `from`. */
  const sortGroup = (group: StandingRow[], from: number): StandingRow[] => {
    if (group.length < 2) return group
    if (from >= tiebreakers.length) return [...group].sort(finalOrder)
    const criterion = tiebreakers[from]!
    let key: (r: StandingRow) => number
    if (criterion === "dg") key = (r) => r.dg
    else if (criterion === "gf") key = (r) => r.gf
    else if (criterion === "fairplay") key = (r) => -(options.fairPlay?.[r.teamId] ?? 0)
    else {
      // Minitabla solo con los partidos entre los empatados
      const ids = new Set(group.map((r) => r.teamId))
      const mini = new Map(group.map((r) => [r.teamId, emptyRow(r.teamId)]))
      accumulate(mini, played.filter((m) => ids.has(m.home) && ids.has(m.away)), points, false)
      key = (r) => {
        const x = mini.get(r.teamId)!
        return x.pts * 10_000 + x.dg
      }
    }
    return splitByKey(group, key).flatMap((g) => sortGroup(g, from + 1))
  }

  return splitByKey(list, (r) => r.pts).flatMap((g) => sortGroup(g, 0))
}

/** Ordena de mayor a menor por `key` y agrupa los empates consecutivos. */
function splitByKey(rows: StandingRow[], key: (r: StandingRow) => number): StandingRow[][] {
  const sorted = [...rows].sort((a, b) => key(b) - key(a))
  const groups: StandingRow[][] = []
  for (const r of sorted) {
    const last = groups[groups.length - 1]
    if (last && key(last[0]!) === key(r)) last.push(r)
    else groups.push([r])
  }
  return groups
}

/**
 * Cruces de liguilla por siembra: 1 vs N, 2 vs N-1…
 * Devuelve pares [mejor sembrado, peor sembrado] en orden de cuadro.
 */
export function playoffSeeds<T extends { teamId: string }>(standings: T[], qualified: number): [T, T][] {
  const top = standings.slice(0, qualified)
  const pairs: [T, T][] = []
  for (let i = 0; i < qualified / 2; i++) {
    const hi = top[i]
    const lo = top[qualified - 1 - i]
    if (hi && lo) pairs.push([hi, lo])
  }
  // Orden de cuadro: 1v8, 4v5, 2v7, 3v6 → 1 y 2 solo se cruzan en la final
  if (pairs.length === 4) return [pairs[0]!, pairs[3]!, pairs[1]!, pairs[2]!]
  // 16 clasificados: 1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11
  if (pairs.length === 8) return [0, 7, 3, 4, 1, 6, 2, 5].map((i) => pairs[i]!)
  return pairs
}
