import { describe, expect, it } from "vitest"
import { AcceptInvite, CreateInvite, phone, SeasonConfig, time } from "../src"

describe("SeasonConfig", () => {
  it("un objeto vacío produce la configuración por defecto completa", () => {
    const c = SeasonConfig.parse({})
    expect(c.points).toEqual({ win: 3, draw: 1, loss: 0 })
    expect(c.discipline.blueCard.enabled).toBe(false)
    expect(c.playoffs).toMatchObject({ qualified: 4, series: "unico", drawTiebreak: "posicion_tabla", minAttendance: 0 })
    expect(c.public).toBe(true)
  })

  it("acepta mejor de 3 con penales, azul y mínimo de asistencias", () => {
    const c = SeasonConfig.parse({
      playoffs: { qualified: 8, series: "mejor_de_3", drawTiebreak: "penales", minAttendance: 5 },
      discipline: { blueCard: { enabled: true, minutes: 2 } },
    })
    expect(c.playoffs.series).toBe("mejor_de_3")
    expect(c.discipline.blueCard).toEqual({ enabled: true, minutes: 2 })
  })

  it("rechaza más clasificados que cupos y descenso que se traslapa con la liguilla", () => {
    expect(SeasonConfig.safeParse({ slots: 6, playoffs: { qualified: 8 } }).success).toBe(false)
    expect(SeasonConfig.safeParse({ slots: 8, playoffs: { qualified: 4 }, promotion: { relegated: 5 } }).success).toBe(false)
  })

  it("rechaza clasificados que no forman un cuadro (6)", () => {
    expect(SeasonConfig.safeParse({ playoffs: { qualified: 6 } }).success).toBe(false)
  })

  it("rechaza desempates repetidos", () => {
    expect(SeasonConfig.safeParse({ tiebreakers: ["dg", "dg"] }).success).toBe(false)
  })
})

describe("formatos", () => {
  it("teléfono: normaliza a 10 dígitos", () => {
    expect(phone.parse("+52 81 1234 5678")).toBe("8112345678")
    expect(phone.safeParse("1234").success).toBe(false)
  })
  it("hora HH:MM", () => {
    expect(time.safeParse("19:30").success).toBe(true)
    expect(time.safeParse("24:00").success).toBe(false)
  })
})

describe("invitaciones", () => {
  it("jugador necesita equipo y dorsal", () => {
    expect(CreateInvite.safeParse({ name: "Marco Solís", contact: "8112345678", role: "jugador" }).success).toBe(false)
    expect(CreateInvite.safeParse({ name: "Marco Solís", contact: "8112345678", role: "jugador", teamId: "0190f1e2-7a5b-7c3d-8e9f-0a1b2c3d4e5f", number: 9 }).success).toBe(true)
  })
  it("árbitro no necesita equipo", () => {
    expect(CreateInvite.safeParse({ name: "Carlos Ruiz", contact: "carlos@liga.mx", role: "arbitro" }).success).toBe(true)
  })
  it("aceptar exige aviso de privacidad y normaliza el código", () => {
    const base = { code: "tig-2026", name: "Marco Solís", email: "Marco@Correo.mx", phone: "81 1234 5678", password: "futbol2026" }
    expect(AcceptInvite.safeParse(base).success).toBe(false)
    const ok = AcceptInvite.parse({ ...base, acceptPrivacy: true })
    expect(ok.code).toBe("TIG-2026")
    expect(ok.email).toBe("marco@correo.mx")
  })
})
