import { describe, expect, it } from "vitest"
import { addDays, addMinutes, moveConflicts, roundRobin, scheduleSeason, slotsPerWeek, weekdayOf, weekSlots, type DaySchedule } from "../src"

const teams = (n: number, p = "t") => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)
// 2026-11-14 es sábado
const SAT = "2026-11-14"

describe("fechas", () => {
  it("weekday y suma de días sin depender de la zona horaria", () => {
    expect(weekdayOf(SAT)).toBe(6)
    expect(addDays(SAT, 1)).toBe("2026-11-15")
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addMinutes("19:00", 75)).toBe("20:15")
  })
})

describe("ROADMAP 12.1: caso Las TKT", () => {
  // 1 sede, 4 canchas. Liga A usa canchas 1-2, Liga B canchas 3-4. 4 partidos por cancha el sábado.
  const dayA: DaySchedule = { weekday: 6, firstTime: "17:00", slotMinutes: 60, slots: 4, fields: ["Cancha 1", "Cancha 2"] }
  const dayB: DaySchedule = { ...dayA, fields: ["Cancha 3", "Cancha 4"] }

  it("cada liga tiene 8 horarios y admite 16 equipos en jornada de 1 día", () => {
    expect(slotsPerWeek([dayA])).toBe(8)
    const a = scheduleSeason({ pairings: roundRobin(teams(16, "a")), startDate: SAT, days: [dayA] })
    expect(a.unscheduledRounds).toEqual([])
    expect(a.skippedWeeks).toEqual([])
    expect(a.matches).toHaveLength(120)
  })

  it("sin choques de cancha entre las dos ligas y 16 horarios llenos al día", () => {
    const a = scheduleSeason({ pairings: roundRobin(teams(16, "a")), startDate: SAT, days: [dayA] })
    const b = scheduleSeason({ pairings: roundRobin(teams(16, "b")), startDate: SAT, days: [dayB], busy: a.matches })
    const all = [...a.matches, ...b.matches]
    const keys = all.map((x) => `${x.date}|${x.time}|${x.field}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(all.filter((x) => x.date === SAT)).toHaveLength(16)
  })

  it("rota horarios: nadie juega siempre a la misma hora", () => {
    const a = scheduleSeason({ pairings: roundRobin(teams(16, "a")), startDate: SAT, days: [dayA] })
    for (const t of teams(16, "a")) {
      const times = a.matches.filter((x) => x.home === t || x.away === t).map((x) => x.time)
      const max = Math.max(...["17:00", "18:00", "19:00", "20:00"].map((h) => times.filter((x) => x === h).length))
      expect(max).toBeLessThanOrEqual(6) // 15 partidos en 4 horarios: reparto cercano a 4
    }
  })
})

describe("ROADMAP 12.2: liga de lunes a viernes", () => {
  it("10 equipos, 1 cancha y 1 partido diario: cada jornada ocupa la semana con un partido por día", () => {
    const days: DaySchedule[] = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, firstTime: "20:00", slotMinutes: 60, slots: 1, fields: ["Cancha 1"] }))
    const monday = "2026-11-16"
    const r = scheduleSeason({ pairings: roundRobin(teams(10)), startDate: monday, days })
    expect(r.unscheduledRounds).toEqual([])
    const first = r.matches.filter((x) => x.round === 1)
    expect(first.map((x) => weekdayOf(x.date)).sort()).toEqual([1, 2, 3, 4, 5])
    expect(r.matches.filter((x) => x.round === 2)[0]!.date).toBe(addDays(monday, 7))
  })
})

describe("excepciones", () => {
  const sat: DaySchedule = { weekday: 6, firstTime: "17:00", slotMinutes: 60, slots: 2, fields: ["C1", "C2"] }

  it("un festivo recorre la jornada a la siguiente semana", () => {
    const r = scheduleSeason({ pairings: roundRobin(teams(8)), startDate: SAT, days: [sat], excludedDates: [addDays(SAT, 7)] })
    expect(r.skippedWeeks).toEqual([{ weekStart: addDays(SAT, 7), round: 2, available: 0, needed: 4 }])
    expect(r.matches.find((x) => x.round === 2)!.date).toBe(addDays(SAT, 14))
  })

  it("una cancha bloqueada resta horarios y, si no alcanza, recorre la jornada", () => {
    const slots = weekSlots(SAT, { days: [sat], blocks: [{ date: SAT, field: "C1" }] })
    expect(slots).toHaveLength(2)
    const r = scheduleSeason({ pairings: roundRobin(teams(8)), startDate: SAT, days: [sat], blocks: [{ date: SAT, field: "C1" }] })
    expect(r.matches.find((x) => x.round === 1)!.date).toBe(addDays(SAT, 7))
  })

  it("si nunca alcanza, reporta las jornadas sin programar", () => {
    const r = scheduleSeason({ pairings: roundRobin(teams(8)), startDate: SAT, days: [{ ...sat, slots: 1 }], maxWeeks: 3 })
    expect(r.unscheduledRounds.length).toBe(7)
    expect(r.matches).toHaveLength(0)
  })
})

describe("moveConflicts (ROADMAP 5.2)", () => {
  const base = { venueId: "v1", round: 1, date: SAT, time: "17:00", field: "C1" }
  const a = { ...base, id: "a", home: "t1", away: "t2", refereeId: "r1" }
  it("detecta cancha ocupada, árbitro ocupado, equipo con dos partidos y bloqueos", () => {
    const others = [
      { ...base, id: "b", home: "t3", away: "t4", refereeId: "r2" },
      { ...base, id: "c", field: "C2", home: "t5", away: "t6", refereeId: "r1" },
      { ...base, id: "d", round: 2, time: "19:00", field: "C2", home: "t1", away: "t7" },
    ]
    const kinds = moveConflicts(a, others, { blocks: [{ date: SAT, field: "C1", venueId: "v1" }], excludedDates: [SAT] }).map((c) => c.kind)
    expect(kinds).toEqual(["cancha_ocupada", "arbitro_ocupado", "equipo_mismo_dia", "cancha_bloqueada", "fecha_excluida"])
  })
  it("la misma cancha en otra sede no choca", () => {
    expect(moveConflicts(a, [{ ...base, venueId: "v2", id: "x", home: "t8", away: "t9" }])).toEqual([])
  })
})
