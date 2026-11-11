/** Eventos que mueven el marcador. Un autogol suma al rival del jugador que lo anota. */
export type ScoringEvent = { type: string; side: "home" | "away" }

export function scoreFromEvents(events: ScoringEvent[]) {
  let home = 0
  let away = 0
  for (const e of events) {
    const scores = e.type === "gol" || e.type === "penal"
    const own = e.type === "autogol"
    if (!scores && !own) continue
    // Gol propio: cuenta para su lado; autogol: para el rival
    if ((e.side === "home") !== own) home++
    else away++
  }
  return { home, away }
}
