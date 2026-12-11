import { eq } from "drizzle-orm"
import postgres from "postgres"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { SeasonConfig } from "@kaibil/contracts"
import { createDb, schema as s, type Database } from "../src"
import { runMigrations } from "../src/migrate"

/**
 * Pruebas contra PostgreSQL real: cada corrida crea una base desechable, aplica las migraciones y la borra.
 * Requiere TEST_DATABASE_URL (o la base de desarrollo de infra/compose/dev.yml).
 */
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://kaibil:kaibil@localhost:5433/postgres"
const dbName = `kaibil_test_${Date.now()}`
const url = ADMIN_URL.replace(/\/[^/]+$/, `/${dbName}`)
let db: Database
const admin = postgres(ADMIN_URL, { max: 1 })

beforeAll(async () => {
  await admin.unsafe(`create database ${dbName}`)
  await runMigrations(url)
  db = createDb(url)
})

afterAll(async () => {
  await db?.$client.end()
  await admin.unsafe(`drop database if exists ${dbName} with (force)`)
  await admin.end()
})

/** Espera que la promesa falle por una restricción de PostgreSQL con ese nombre. */
async function rejects(p: Promise<unknown>, constraint: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e as { cause?: { constraint_name?: string; constraint?: string }; constraint_name?: string },
  )
  expect(err, `se esperaba violar ${constraint}`).not.toBeNull()
  const name = err?.cause?.constraint_name ?? err?.cause?.constraint ?? err?.constraint_name
  expect(name).toBe(constraint)
}

const config = SeasonConfig.parse({})

async function league(name: string) {
  const [l] = await db.insert(s.leagues).values({ name, modality: "7v7", category: "varonil" }).returning()
  const [season] = await db.insert(s.seasons).values({ leagueId: l!.id, name: "Apertura 2027", startDate: "2027-01-09", config }).returning()
  return { league: l!, season: season! }
}

async function team(seasonId: string, name: string) {
  const [t] = await db.insert(s.teams).values({ name, short: name.slice(0, 3).toUpperCase(), primaryColor: "#ff0000", secondaryColor: "#ffffff" }).returning()
  const [st] = await db.insert(s.seasonTeams).values({ seasonId, teamId: t!.id }).returning()
  return { team: t!, seasonTeam: st! }
}

async function user(email: string, phone: string) {
  const [u] = await db.insert(s.users).values({ name: "Prueba", email, phone, passwordHash: "x" }).returning()
  return u!
}

describe("instancia y usuarios", () => {
  it("solo existe una fila de configuración", async () => {
    const row = { name: "Las TKT", short: "LT", color: "#d7182a", modules: { envivo: true, liguilla: true, estadisticas: true, pagos: true }, fees: { inscripcion: 180000, arbitraje: 25000, roja: 20000, amarilla: 5000 } }
    await db.insert(s.instanceConfig).values(row)
    await rejects(db.insert(s.instanceConfig).values({ ...row, id: 2 }), "instance_config_single_row")
  })

  it("el correo es único sin importar mayúsculas", async () => {
    await user("ana@liga.mx", "8110000001")
    await rejects(user("ANA@liga.mx", "8110000002"), "users_email_unique")
  })

  it("roles de instancia: DT y jugador no se asignan aquí", async () => {
    const u = await user("roles@liga.mx", "8110000003")
    await db.insert(s.userRoles).values({ userId: u.id, role: "arbitro" })
    await rejects(db.insert(s.userRoles).values({ userId: u.id, role: "dt" }), "user_roles_instance_only")
  })

  it("una invitación de jugador exige equipo", async () => {
    await rejects(db.insert(s.invites).values({ code: "TIG-0001", name: "X", contact: "8110000000", role: "jugador", expiresAt: new Date(Date.now() + 86_400_000) }), "invites_team_required")
  })
})

describe("ROADMAP 5.1: un jugador por liga", () => {
  it("no puede estar en dos equipos de la misma temporada; tras la baja sí (transferencia)", async () => {
    const { season } = await league("Liga 5.1")
    const tigres = await team(season.id, "Tigres")
    const pumas = await team(season.id, "Pumas")
    const [juan] = await db.insert(s.players).values({ name: "Juan Pérez" }).returning()
    const [r] = await db.insert(s.rosters).values({ seasonTeamId: tigres.seasonTeam.id, seasonId: season.id, playerId: juan!.id, number: 9 }).returning()
    await rejects(db.insert(s.rosters).values({ seasonTeamId: pumas.seasonTeam.id, seasonId: season.id, playerId: juan!.id, number: 10 }), "rosters_one_team_per_season")
    await db.update(s.rosters).set({ leftAt: new Date() }).where(eq(s.rosters.id, r!.id))
    await db.insert(s.rosters).values({ seasonTeamId: pumas.seasonTeam.id, seasonId: season.id, playerId: juan!.id, number: 10 })
  })

  it("sí puede jugar en ligas distintas (ROADMAP 12.4)", async () => {
    const a = await league("Liga 12.4 A")
    const b = await league("Liga 12.4 B")
    const ta = await team(a.season.id, "Tigres B")
    const tb = await team(b.season.id, "Leones")
    const [p] = await db.insert(s.players).values({ name: "Juan" }).returning()
    await db.insert(s.rosters).values({ seasonTeamId: ta.seasonTeam.id, seasonId: a.season.id, playerId: p!.id, number: 9 })
    await db.insert(s.rosters).values({ seasonTeamId: tb.seasonTeam.id, seasonId: b.season.id, playerId: p!.id, number: 9 })
  })

  it("el plantel no puede apuntar a un equipo de otra temporada", async () => {
    const a = await league("Liga FK A")
    const b = await league("Liga FK B")
    const t = await team(a.season.id, "Rayos")
    const [p] = await db.insert(s.players).values({ name: "Pedro" }).returning()
    await rejects(db.insert(s.rosters).values({ seasonTeamId: t.seasonTeam.id, seasonId: b.season.id, playerId: p!.id, number: 1 }), "rosters_season_team_fk")
  })

  it("dorsal único por equipo", async () => {
    const { season } = await league("Liga dorsal")
    const t = await team(season.id, "Halcones")
    const [p1, p2] = await db.insert(s.players).values([{ name: "Uno" }, { name: "Dos" }]).returning()
    await db.insert(s.rosters).values({ seasonTeamId: t.seasonTeam.id, seasonId: season.id, playerId: p1!.id, number: 7 })
    await rejects(db.insert(s.rosters).values({ seasonTeamId: t.seasonTeam.id, seasonId: season.id, playerId: p2!.id, number: 7 }), "rosters_number_per_team")
  })
})

describe("temporadas y partidos", () => {
  it("una sola temporada abierta por liga", async () => {
    const { league: l } = await league("Liga abierta")
    await rejects(db.insert(s.seasons).values({ leagueId: l.id, name: "Clausura 2027", startDate: "2027-07-01", config }), "seasons_one_open_per_league")
  })

  async function setupMatchContext(name: string) {
    const { season } = await league(name)
    const a = await team(season.id, `${name} A`)
    const b = await team(season.id, `${name} B`)
    const c = await team(season.id, `${name} C`)
    const d = await team(season.id, `${name} D`)
    const [venue] = await db.insert(s.venues).values({ name: `Sede ${name}`, address: "Calle 1" }).returning()
    const [field] = await db.insert(s.fields).values({ venueId: venue!.id, name: "Cancha 1", surface: "sintetico", modalities: ["7v7"] }).returning()
    const [round] = await db.insert(s.rounds).values({ seasonId: season.id, number: 1 }).returning()
    return { season, a, b, c, d, field: field!, round: round! }
  }

  it("ROADMAP 5.2: una cancha no admite dos partidos a la misma hora; cancelar libera el horario", async () => {
    const x = await setupMatchContext("Cancha")
    const startsAt = new Date("2027-01-09T23:00:00Z")
    const base = { seasonId: x.season.id, roundId: x.round.id, fieldId: x.field.id, startsAt }
    const [m1] = await db.insert(s.matches).values({ ...base, homeId: x.a.seasonTeam.id, awayId: x.b.seasonTeam.id }).returning()
    await rejects(db.insert(s.matches).values({ ...base, homeId: x.c.seasonTeam.id, awayId: x.d.seasonTeam.id }), "matches_field_slot_unique")
    await db.update(s.matches).set({ status: "cancelado" }).where(eq(s.matches.id, m1!.id))
    await db.insert(s.matches).values({ ...base, homeId: x.c.seasonTeam.id, awayId: x.d.seasonTeam.id })
  })

  it("un equipo no juega contra sí mismo ni contra uno de otra temporada", async () => {
    const x = await setupMatchContext("Equipos")
    const other = await league("Otra")
    const foreign = await team(other.season.id, "Ajeno")
    const base = { seasonId: x.season.id, roundId: x.round.id }
    await rejects(db.insert(s.matches).values({ ...base, homeId: x.a.seasonTeam.id, awayId: x.a.seasonTeam.id }), "matches_distinct_teams")
    await rejects(db.insert(s.matches).values({ ...base, homeId: x.a.seasonTeam.id, awayId: foreign.seasonTeam.id }), "matches_away_fk")
  })

  it("un solo árbitro central por partido", async () => {
    const x = await setupMatchContext("Arbitros")
    const [m] = await db.insert(s.matches).values({ seasonId: x.season.id, roundId: x.round.id, homeId: x.a.seasonTeam.id, awayId: x.b.seasonTeam.id }).returning()
    const r1 = await user("ref1@liga.mx", "8110000011")
    const r2 = await user("ref2@liga.mx", "8110000012")
    await db.insert(s.matchReferees).values({ matchId: m!.id, userId: r1.id })
    await rejects(db.insert(s.matchReferees).values({ matchId: m!.id, userId: r2.id }), "match_referees_one_central")
    await db.insert(s.matchReferees).values({ matchId: m!.id, userId: r2.id, role: "asistente" })
  })

  it("eventos: el sync_id evita duplicados del modo sin internet", async () => {
    const x = await setupMatchContext("Eventos")
    const [m] = await db.insert(s.matches).values({ seasonId: x.season.id, roundId: x.round.id, homeId: x.a.seasonTeam.id, awayId: x.b.seasonTeam.id }).returning()
    const [p] = await db.insert(s.players).values({ name: "Goleador" }).returning()
    const ev = { matchId: m!.id, type: "gol" as const, minute: 10, seasonTeamId: x.a.seasonTeam.id, playerId: p!.id, syncId: "0190f1e2-7a5b-7c3d-8e9f-0a1b2c3d4e5f" }
    await db.insert(s.matchEvents).values(ev)
    await rejects(db.insert(s.matchEvents).values(ev), "match_events_sync_id_unique")
  })
})

describe("pagos", () => {
  it("pagado exige fecha y método; arbitraje único por equipo y partido", async () => {
    const { season } = await league("Liga pagos")
    const t = await team(season.id, "Cometas")
    const t2 = await team(season.id, "Toros")
    const [round] = await db.insert(s.rounds).values({ seasonId: season.id, number: 1 }).returning()
    const [m] = await db.insert(s.matches).values({ seasonId: season.id, roundId: round!.id, homeId: t.seasonTeam.id, awayId: t2.seasonTeam.id }).returning()
    await rejects(db.insert(s.payments).values({ seasonTeamId: t.seasonTeam.id, concept: "inscripcion", description: "Inscripción", amount: 180000, status: "pagado" }), "payments_paid_consistency")
    const fee = { seasonTeamId: t.seasonTeam.id, concept: "arbitraje" as const, description: "Arbitraje J1", amount: 25000, matchId: m!.id }
    await db.insert(s.payments).values(fee)
    await rejects(db.insert(s.payments).values(fee), "payments_referee_fee_unique")
  })
})
