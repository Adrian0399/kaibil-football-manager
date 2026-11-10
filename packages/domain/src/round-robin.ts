export type Pairing = {
  round: number
  home: string
  away: string
}

export type RoundRobinOptions = {
  /** Ida y vuelta: repite el calendario invirtiendo local y visitante */
  doubleRound?: boolean
}

export const BYE = "__descanso__"

/**
 * Genera el calendario de todos contra todos con el método del círculo (Berger).
 * Con N equipos: N-1 jornadas si N es par, N jornadas si es impar (un equipo descansa cada jornada).
 * Alterna local y visitante para que nadie encadene muchos partidos de local.
 */
export function roundRobin(teamIds: string[], options: RoundRobinOptions = {}): Pairing[] {
  if (teamIds.length < 2) return []
  const teams = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, BYE]
  const n = teams.length
  const rounds = n - 1
  const half = n / 2
  const pairings: Pairing[] = []

  let rotation = [...teams]
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < half; i++) {
      const a = rotation[i]!
      const b = rotation[n - 1 - i]!
      if (a === BYE || b === BYE) continue
      // Equipo fijo: alterna cada jornada. Resto: por posición en el círculo.
      // Resultado: localías balanceadas (diferencia máx. 1) y máx. 2 partidos seguidos de local o visita.
      const swap = i === 0 ? r % 2 === 1 : i % 2 === 1
      pairings.push({ round: r + 1, home: swap ? b : a, away: swap ? a : b })
    }
    // Rotar todos menos el primero
    rotation = [rotation[0]!, rotation[n - 1]!, ...rotation.slice(1, n - 1)]
  }

  if (options.doubleRound) {
    const second = pairings.map((p) => ({ round: p.round + rounds, home: p.away, away: p.home }))
    return [...pairings, ...second]
  }
  return pairings
}

/** Equipo que descansa en cada jornada (solo con número impar de equipos). */
export function restingTeams(teamIds: string[], pairings: Pairing[]): Map<number, string> {
  const result = new Map<number, string>()
  if (teamIds.length % 2 === 0) return result
  const rounds = new Set(pairings.map((p) => p.round))
  for (const r of rounds) {
    const playing = new Set(pairings.filter((p) => p.round === r).flatMap((p) => [p.home, p.away]))
    const rest = teamIds.find((t) => !playing.has(t))
    if (rest) result.set(r, rest)
  }
  return result
}

export type Slot = { date: string; time: string; field: string }

/**
 * Capacidad de una jornada: cuántos horarios hay contra cuántos partidos se necesitan.
 */
export function roundCapacity(teamCount: number, slotsPerRound: number) {
  const needed = Math.floor(teamCount / 2)
  return { needed, available: slotsPerRound, fits: slotsPerRound >= needed, missing: Math.max(0, needed - slotsPerRound) }
}
