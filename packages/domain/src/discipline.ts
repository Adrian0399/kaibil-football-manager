/**
 * Disciplina (ROADMAP 4.11 y decisión 9).
 * Por defecto hay amarilla y roja; la azul (expulsión temporal) se activa por liga.
 */

export type CardType = "amarilla" | "roja" | "azul"

export type DisciplineConfig = {
  /** Amarillas acumuladas en la temporada que suspenden 1 partido (0 = no suspende) */
  yellowsForSuspension: number
  /** Partidos de suspensión por roja directa */
  redGames: number
  /** ¿Dos amarillas en el mismo partido son roja? */
  secondYellowIsRed: boolean
  blueCard: { enabled: boolean; minutes: number }
}

export const DEFAULT_DISCIPLINE: DisciplineConfig = {
  yellowsForSuspension: 3,
  redGames: 1,
  secondYellowIsRed: true,
  blueCard: { enabled: false, minutes: 5 },
}

export type CardEvent = { playerId: string; teamId: string; type: CardType }

export type Suspension = { playerId: string; teamId: string; games: number; reason: "roja" | "doble_amarilla" | "amarillas" }

/**
 * Suspensiones que genera un partido al cerrar la cédula.
 * `priorYellows`: amarillas que cada jugador ya tenía en la temporada antes de este partido.
 * La azul nunca suspende: solo saca al jugador unos minutos.
 */
export function suspensionsFromMatch(cards: CardEvent[], priorYellows: Map<string, number>, config: DisciplineConfig): Suspension[] {
  const out: Suspension[] = []
  const byPlayer = new Map<string, CardEvent[]>()
  for (const c of cards) byPlayer.set(c.playerId, [...(byPlayer.get(c.playerId) ?? []), c])

  for (const [playerId, list] of byPlayer) {
    const teamId = list[0]!.teamId
    const reds = list.filter((c) => c.type === "roja").length
    const yellows = list.filter((c) => c.type === "amarilla").length
    if (reds > 0) {
      out.push({ playerId, teamId, games: config.redGames, reason: "roja" })
      continue
    }
    if (config.secondYellowIsRed && yellows >= 2) {
      out.push({ playerId, teamId, games: config.redGames, reason: "doble_amarilla" })
      continue
    }
    if (config.yellowsForSuspension > 0 && yellows > 0) {
      const before = priorYellows.get(playerId) ?? 0
      const after = before + yellows
      // Suspende cada vez que se cruza un múltiplo del umbral (3, 6, 9…)
      const crossed = Math.floor(after / config.yellowsForSuspension) - Math.floor(before / config.yellowsForSuspension)
      if (crossed > 0) out.push({ playerId, teamId, games: crossed, reason: "amarillas" })
    }
  }
  return out
}
