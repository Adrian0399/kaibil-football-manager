import { describe, expect, it } from "vitest"
import { attendanceByPlayer, DEFAULT_DISCIPLINE, nextRoundPairs, playoffEligible, resolveSeries, suspensionsFromMatch, type SeriesGame } from "../src"

const g = (homeGoals: number, awayGoals: number, pens?: [number, number], home = "A", away = "B"): SeriesGame => ({
  homeId: home,
  awayId: away,
  homeGoals,
  awayGoals,
  ...(pens ? { homePens: pens[0], awayPens: pens[1] } : {}),
})

describe("resolveSeries: partido único", () => {
  it("gana quien mete más goles", () => {
    expect(resolveSeries([g(1, 2)], "A", "B", { series: "unico", drawTiebreak: "penales" }).winner).toBe("B")
  })
  it("empate + penales: espera la tanda y luego decide", () => {
    expect(resolveSeries([g(1, 1)], "A", "B", { series: "unico", drawTiebreak: "penales" })).toMatchObject({ winner: undefined, pendingTiebreak: 1 })
    expect(resolveSeries([g(1, 1, [3, 4])], "A", "B", { series: "unico", drawTiebreak: "penales" }).winner).toBe("B")
  })
  it("empate + shootouts funciona igual que penales", () => {
    expect(resolveSeries([g(0, 0, [2, 1])], "A", "B", { series: "unico", drawTiebreak: "shootout" }).winner).toBe("A")
  })
  it("empate + mejor posición en la tabla: avanza el mejor sembrado", () => {
    expect(resolveSeries([g(2, 2, undefined, "B", "A")], "A", "B", { series: "unico", drawTiebreak: "posicion_tabla" }).winner).toBe("A")
  })
  it("sin partidos jugados pide jugar", () => {
    expect(resolveSeries([], "A", "B", { series: "unico", drawTiebreak: "penales" }).needsAnotherGame).toBe(true)
  })
})

describe("resolveSeries: mejor de 3", () => {
  const cfg = { series: "mejor_de_3", drawTiebreak: "penales" } as const
  it("2-0 termina sin tercer partido", () => {
    expect(resolveSeries([g(1, 0), g(0, 2, undefined, "B", "A")], "A", "B", cfg)).toMatchObject({ winner: "A", needsAnotherGame: false })
  })
  it("1-1 pide el tercer partido", () => {
    expect(resolveSeries([g(1, 0), g(2, 0, undefined, "B", "A")], "A", "B", cfg)).toMatchObject({ winner: undefined, needsAnotherGame: true })
  })
  it("el tercero decide", () => {
    expect(resolveSeries([g(1, 0), g(2, 0, undefined, "B", "A"), g(0, 1)], "A", "B", cfg).winner).toBe("B")
  })
  it("con desempate por tabla, una serie igualada tras 3 partidos la gana el mejor sembrado", () => {
    const tabla = { series: "mejor_de_3", drawTiebreak: "posicion_tabla" } as const
    expect(resolveSeries([g(1, 0), g(1, 0, undefined, "B", "A"), g(1, 1)], "A", "B", tabla).winner).toBe("A")
  })
  it("ignora partidos de más", () => {
    expect(resolveSeries([g(1, 0), g(1, 0), g(0, 5), g(0, 5)], "A", "B", cfg).winner).toBe("A")
  })
})

describe("nextRoundPairs", () => {
  it("empareja ganadores en orden de cuadro con el mejor sembrado de local", () => {
    const seed: Record<string, number> = { s1: 1, s5: 5, s2: 2, s3: 3 }
    expect(nextRoundPairs(["s5", "s1", "s2", "s3"], (t) => seed[t]!)).toEqual([
      ["s1", "s5"],
      ["s2", "s3"],
    ])
  })
})

describe("asistencia mínima para liguilla (decisión 8)", () => {
  it("cuenta partidos con pase de lista, sin duplicar", () => {
    const att = attendanceByPlayer([["p1", "p2"], ["p1"], ["p1", "p1"]])
    expect(att.get("p1")).toBe(3)
    expect(att.get("p2")).toBe(1)
  })
  it("0 = sin mínimo", () => {
    expect(playoffEligible(0, 0)).toBe(true)
    expect(playoffEligible(4, 5)).toBe(false)
    expect(playoffEligible(5, 5)).toBe(true)
  })
})

describe("suspensionsFromMatch", () => {
  const cfg = DEFAULT_DISCIPLINE
  it("roja directa suspende los partidos configurados", () => {
    expect(suspensionsFromMatch([{ playerId: "p", teamId: "t", type: "roja" }], new Map(), { ...cfg, redGames: 2 })).toEqual([{ playerId: "p", teamId: "t", games: 2, reason: "roja" }])
  })
  it("doble amarilla en el partido cuenta como roja", () => {
    const cards = [
      { playerId: "p", teamId: "t", type: "amarilla" as const },
      { playerId: "p", teamId: "t", type: "amarilla" as const },
    ]
    expect(suspensionsFromMatch(cards, new Map(), cfg)[0]!.reason).toBe("doble_amarilla")
  })
  it("acumulación: suspende al llegar a 3, no a la 4.ª, otra vez a la 6.ª", () => {
    const y = [{ playerId: "p", teamId: "t", type: "amarilla" as const }]
    expect(suspensionsFromMatch(y, new Map([["p", 2]]), cfg)).toHaveLength(1)
    expect(suspensionsFromMatch(y, new Map([["p", 3]]), cfg)).toHaveLength(0)
    expect(suspensionsFromMatch(y, new Map([["p", 5]]), cfg)).toHaveLength(1)
  })
  it("la tarjeta azul no suspende", () => {
    expect(suspensionsFromMatch([{ playerId: "p", teamId: "t", type: "azul" }], new Map(), { ...cfg, blueCard: { enabled: true, minutes: 5 } })).toEqual([])
  })
  it("umbral 0 desactiva la acumulación", () => {
    expect(suspensionsFromMatch([{ playerId: "p", teamId: "t", type: "amarilla" }], new Map([["p", 10]]), { ...cfg, yellowsForSuspension: 0 })).toEqual([])
  })
})
