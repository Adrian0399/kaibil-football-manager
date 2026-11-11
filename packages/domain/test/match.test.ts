import { describe, expect, it } from "vitest"
import { scoreFromEvents } from "../src"

describe("scoreFromEvents", () => {
  it("goles, penales y autogoles (el autogol suma al rival)", () => {
    expect(
      scoreFromEvents([
        { type: "gol", side: "home" },
        { type: "penal", side: "away" },
        { type: "autogol", side: "away" },
        { type: "amarilla", side: "home" },
      ]),
    ).toEqual({ home: 2, away: 1 })
  })
  it("sin eventos, 0-0", () => expect(scoreFromEvents([])).toEqual({ home: 0, away: 0 }))
})
