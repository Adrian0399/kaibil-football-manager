import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { io, type Socket } from "socket.io-client"
import { SeasonConfig } from "@kaibil/contracts"
import { schema as s } from "@kaibil/db"
import { setupInstance, startHarness, WEB, type Client, type Harness } from "./harness"

let h: Harness
let admin: Client
let url: string
let matchId: string
const sockets: Socket[] = []

function connect(origin = WEB) {
  const socket = io(url, { path: "/socket.io", addTrailingSlash: false, transports: ["websocket"], extraHeaders: { origin }, reconnection: false, forceNew: true })
  sockets.push(socket)
  return socket
}

const connected = (socket: Socket) =>
  new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve())
    socket.once("connect_error", reject)
  })

const next = (socket: Socket, ms = 2000) =>
  new Promise<{ id: string } | null>((resolve) => {
    const t = setTimeout(() => resolve(null), ms)
    socket.once("match", (msg: { id: string }) => {
      clearTimeout(t)
      resolve(msg)
    })
  })

beforeAll(async () => {
  h = await startHarness()
  admin = await setupInstance(h)
  await h.app.listen({ port: 0, host: "127.0.0.1" })
  url = await h.app.getUrl()
  const [league] = await h.db.insert(s.leagues).values({ name: "Liga 7v7", modality: "7v7", category: "varonil" }).returning()
  const [season] = await h.db.insert(s.seasons).values({ leagueId: league!.id, name: "Apertura", startDate: "2027-01-09", status: "en_curso", config: SeasonConfig.parse({}) }).returning()
  const ids: string[] = []
  for (const name of ["Tigres", "Leones"]) {
    const [team] = await h.db.insert(s.teams).values({ name, short: name.slice(0, 3).toUpperCase(), primaryColor: "#ea580c", secondaryColor: "#111827" }).returning()
    const [st] = await h.db.insert(s.seasonTeams).values({ seasonId: season!.id, teamId: team!.id }).returning()
    ids.push(st!.id)
  }
  const [round] = await h.db.insert(s.rounds).values({ seasonId: season!.id, number: 1 }).returning()
  const [m] = await h.db.insert(s.matches).values({ seasonId: season!.id, roundId: round!.id, homeId: ids[0]!, awayId: ids[1]!, startsAt: new Date(Date.UTC(2027, 0, 9, 23)) }).returning()
  matchId = m!.id
})
afterAll(async () => {
  for (const socket of sockets) socket.close()
  await h?.stop()
})

describe("tiempo real", () => {
  it("avisa el id del partido, sin datos, cuando cambia", async () => {
    const socket = connect()
    await connected(socket)
    const msg = next(socket)
    expect((await admin.post(`/matches/${matchId}/status`, { status: "suspendido", reason: "Lluvia" })).status).toBe(200)
    expect(await msg).toEqual({ id: matchId })
  })

  it("no avisa si el cambio falla", async () => {
    const socket = connect()
    await connected(socket)
    const msg = next(socket, 500)
    expect((await admin.post(`/matches/${matchId}/status`, { status: "x", reason: "Lluvia" })).status).toBe(400)
    expect(await msg).toBeNull()
  })

  it("rechaza sockets de otro origen", async () => {
    await expect(connected(connect("https://otro-sitio.example"))).rejects.toThrow()
  })
})
