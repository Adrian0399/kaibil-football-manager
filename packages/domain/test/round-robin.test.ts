import { describe, expect, it } from "vitest"
import { restingTeams, roundCapacity, roundRobin } from "../src"

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)

function check(n: number, doubleRound = false) {
  const ids = teams(n)
  const p = roundRobin(ids, { doubleRound })
  const rounds = (n % 2 === 0 ? n - 1 : n) * (doubleRound ? 2 : 1)
  const perRound = Math.floor(n / 2)
  return { ids, p, rounds, perRound }
}

describe("roundRobin", () => {
  it.each([2, 4, 8, 9, 10, 16])("%i equipos, una vuelta: todos contra todos exactamente una vez", (n) => {
    const { ids, p, rounds, perRound } = check(n)
    expect(new Set(p.map((x) => x.round)).size).toBe(rounds)
    expect(p).toHaveLength((n * (n - 1)) / 2)
    for (let r = 1; r <= rounds; r++) {
      const games = p.filter((x) => x.round === r)
      expect(games).toHaveLength(perRound)
      const playing = games.flatMap((g) => [g.home, g.away])
      expect(new Set(playing).size).toBe(playing.length) // nadie juega dos veces en la jornada
    }
    for (const a of ids)
      for (const b of ids) {
        if (a >= b) continue
        expect(p.filter((x) => (x.home === a && x.away === b) || (x.home === b && x.away === a))).toHaveLength(1)
      }
  })

  it.each([4, 8, 10, 16])("%i equipos: localías balanceadas y máximo 2 seguidas", (n) => {
    const { ids, p, rounds } = check(n)
    for (const t of ids) {
      const seq = Array.from({ length: rounds }, (_, i) => {
        const g = p.find((x) => x.round === i + 1 && (x.home === t || x.away === t))!
        return g.home === t ? "L" : "V"
      })
      const home = seq.filter((s) => s === "L").length
      expect(Math.abs(home - (rounds - home))).toBeLessThanOrEqual(1)
      expect(seq.join("")).not.toMatch(/LLL|VVV/)
    }
  })

  it("ida y vuelta: la segunda vuelta invierte la localía", () => {
    const { p, rounds } = check(6, true)
    expect(new Set(p.map((x) => x.round)).size).toBe(rounds)
    const first = p.filter((x) => x.round <= rounds / 2)
    for (const g of first) expect(p.some((x) => x.round > rounds / 2 && x.home === g.away && x.away === g.home)).toBe(true)
  })

  it("menos de 2 equipos no genera partidos", () => {
    expect(roundRobin([])).toEqual([])
    expect(roundRobin(["a"])).toEqual([])
  })
})

describe("ROADMAP 12.5: número impar", () => {
  it("9 equipos, una vuelta → 9 jornadas y cada equipo descansa una vez", () => {
    const ids = teams(9)
    const p = roundRobin(ids)
    const rest = restingTeams(ids, p)
    expect(rest.size).toBe(9)
    expect(new Set(rest.values()).size).toBe(9)
  })

  it("con número par nadie descansa", () => {
    const ids = teams(8)
    expect(restingTeams(ids, roundRobin(ids)).size).toBe(0)
  })
})

describe("roundCapacity", () => {
  it("ROADMAP 12.1: 16 equipos y 8 horarios caben justo", () => {
    expect(roundCapacity(16, 8)).toEqual({ needed: 8, available: 8, fits: true, missing: 0 })
  })
  it("avisa cuántos horarios faltan", () => {
    expect(roundCapacity(10, 3)).toMatchObject({ needed: 5, fits: false, missing: 2 })
  })
  it("con impar cuenta solo los partidos reales", () => {
    expect(roundCapacity(9, 4).needed).toBe(4)
  })
})
