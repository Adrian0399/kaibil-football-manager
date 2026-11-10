import { describe, expect, it } from "vitest"
import { computeStandings, playoffSeeds, type MatchResult } from "../src"

const m = (round: number, home: string, away: string, homeGoals: number, awayGoals: number, pens?: [number, number]): MatchResult => ({
  round,
  home,
  away,
  homeGoals,
  awayGoals,
  ...(pens ? { homePens: pens[0], awayPens: pens[1] } : {}),
})
const order = (rows: { teamId: string }[]) => rows.map((r) => r.teamId)

describe("computeStandings", () => {
  it("cuenta PJ, PG, PE, PP, GF, GC, DG y puntos", () => {
    const rows = computeStandings(["a", "b", "c"], [m(1, "a", "b", 2, 1), m(2, "b", "c", 0, 0), m(3, "c", "a", 3, 1)])
    const a = rows.find((r) => r.teamId === "a")!
    expect(a).toMatchObject({ pj: 2, pg: 1, pe: 0, pp: 1, gf: 3, gc: 4, dg: -1, pts: 3, form: ["G", "P"] })
    expect(order(rows)).toEqual(["c", "a", "b"])
  })

  it("filtra hasta una jornada (tabla jornada a jornada)", () => {
    const res = [m(1, "a", "b", 1, 0), m(2, "b", "a", 3, 0)]
    expect(order(computeStandings(["a", "b"], res, undefined, 1))).toEqual(["a", "b"])
    expect(order(computeStandings(["a", "b"], res))).toEqual(["b", "a"])
  })

  it("desempata por diferencia y luego goles a favor", () => {
    const rows = computeStandings(["a", "b", "c", "d"], [m(1, "a", "c", 3, 0), m(1, "b", "d", 4, 1)])
    expect(order(rows).slice(0, 2)).toEqual(["b", "a"]) // misma DG (+3), b metió más
  })

  it("enfrentamiento directo con 3 empatados usa una minitabla y no depende del orden de entrada", () => {
    // a, b y c terminan con 3 puntos y DG 0, GF 2. Entre ellos: a le ganó a b, b a c, c a a → empate circular;
    // d desempata: los tres le ganaron 1-0, así que deciden los goles del triángulo.
    const res = [m(1, "a", "b", 1, 0), m(2, "b", "c", 2, 1), m(3, "c", "a", 1, 0)]
    const r1 = computeStandings(["a", "b", "c"], res, undefined, undefined, { tiebreakers: ["h2h"] })
    const r2 = computeStandings(["c", "b", "a"], [...res].reverse(), undefined, undefined, { tiebreakers: ["h2h"] })
    expect(order(r1)).toEqual(order(r2))
  })

  it("enfrentamiento directo entre dos decide antes que el id", () => {
    // z le ganó a a; un ajuste de +3 deja a ambos con 3 puntos. Solo con h2h, z va arriba.
    const rows = computeStandings(["a", "z"], [m(1, "z", "a", 1, 0)], undefined, undefined, { tiebreakers: ["h2h"], adjustments: { a: 3 } })
    expect(rows.map((r) => r.pts)).toEqual([3, 3])
    expect(order(rows)).toEqual(["z", "a"])
  })

  it("orden de desempates configurable: fair play antes que diferencia", () => {
    const res = [m(1, "a", "c", 5, 0), m(1, "b", "d", 1, 0)]
    const rows = computeStandings(["a", "b", "c", "d"], res, undefined, undefined, { tiebreakers: ["fairplay", "dg"], fairPlay: { a: 6, b: 1 } })
    expect(order(rows).slice(0, 2)).toEqual(["b", "a"])
  })

  it("punto extra al ganador de penales tras empate", () => {
    const rows = computeStandings(["a", "b"], [m(1, "a", "b", 1, 1, [4, 3])], { win: 3, draw: 1, loss: 0, shootoutBonus: 1 })
    expect(rows.map((r) => [r.teamId, r.pts])).toEqual([
      ["a", 2],
      ["b", 1],
    ])
  })

  it("sin bono configurado los penales no suman", () => {
    const rows = computeStandings(["a", "b"], [m(1, "a", "b", 1, 1, [4, 3])])
    expect(rows.every((r) => r.pts === 1)).toBe(true)
  })

  it("ajustes manuales del administrador cuentan antes de ordenar", () => {
    const rows = computeStandings(["a", "b"], [m(1, "a", "b", 1, 0)], undefined, undefined, { adjustments: { a: -4 } })
    expect(order(rows)).toEqual(["b", "a"])
    expect(rows[1]!.pts).toBe(-1)
  })

  it("puntos por descanso solo si la liga los da", () => {
    const res = [m(1, "a", "b", 0, 0)]
    const byes = [{ round: 1, teamId: "c" }]
    expect(computeStandings(["a", "b", "c"], res, { win: 3, draw: 1, loss: 0, bye: 3 }, undefined, { byes }).find((r) => r.teamId === "c")!.pts).toBe(3)
    expect(computeStandings(["a", "b", "c"], res, undefined, undefined, { byes }).find((r) => r.teamId === "c")!.pts).toBe(0)
  })

  it("sorteo como último criterio", () => {
    const rows = computeStandings(["a", "b"], [], undefined, undefined, { drawOrder: ["b", "a"] })
    expect(order(rows)).toEqual(["b", "a"])
  })

  it("ROADMAP 12.6: corregir un resultado recalcula desde cero", () => {
    const before = computeStandings(["a", "b"], [m(3, "a", "b", 2, 1)])
    const after = computeStandings(["a", "b"], [m(3, "a", "b", 2, 2)])
    expect(before.map((r) => r.pts)).toEqual([3, 0])
    expect(after.map((r) => r.pts)).toEqual([1, 1])
  })
})

describe("playoffSeeds", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ teamId: `s${i + 1}` }))
  const ids = (pairs: [{ teamId: string }, { teamId: string }][]) => pairs.map(([a, b]) => `${a.teamId}-${b.teamId}`)
  it("4 clasificados: 1v4 y 2v3", () => expect(ids(playoffSeeds(rows(10), 4))).toEqual(["s1-s4", "s2-s3"]))
  it("8 clasificados: 1 y 2 solo se cruzan en la final", () => expect(ids(playoffSeeds(rows(10), 8))).toEqual(["s1-s8", "s4-s5", "s2-s7", "s3-s6"]))
  it("16 clasificados en orden de cuadro", () => expect(ids(playoffSeeds(rows(16), 16))[0]).toBe("s1-s16"))
})
