import type { Pairing } from "./round-robin"

/**
 * Asignación de partidos a fecha, hora y cancha (ROADMAP 4.4 y 7.2).
 * Fechas como "YYYY-MM-DD" y horas como "HH:MM", en la zona horaria de la instancia.
 */

export type DaySchedule = {
  /** 0 = domingo … 6 = sábado */
  weekday: number
  /** Hora del primer partido, "HH:MM" */
  firstTime: string
  /** Minutos por partido, incluidos descanso y limpieza */
  slotMinutes: number
  /** Partidos por cancha ese día */
  slots: number
  /** Canchas disponibles ese día */
  fields: string[]
}

export type SlotRef = { date: string; time: string; field: string }

export type ScheduleInput = {
  pairings: Pairing[]
  /** Fecha desde la que empieza la primera jornada */
  startDate: string
  days: DaySchedule[]
  /** Festivos y vacaciones */
  excludedDates?: string[]
  /** Canchas bloqueadas un día completo (mantenimiento, eventos) */
  blocks?: { date: string; field: string }[]
  /** Horarios ya ocupados por otras ligas de la misma sede */
  busy?: SlotRef[]
  /** Semanas máximas a revisar antes de rendirse (evita ciclos infinitos) */
  maxWeeks?: number
}

export type ScheduledMatch = Pairing & SlotRef

export type ScheduleResult = {
  matches: ScheduledMatch[]
  /** Semanas que se saltaron porque no alcanzaban los horarios (p. ej. por un festivo) */
  skippedWeeks: { weekStart: string; round: number; available: number; needed: number }[]
  /** Jornadas que no se pudieron programar */
  unscheduledRounds: number[]
}

// ---------------------------------------------------------------- fechas sin zona horaria

function parse(iso: string) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}

export function addDays(iso: string, days: number) {
  return new Date(parse(iso) + days * 86_400_000).toISOString().slice(0, 10)
}

export function weekdayOf(iso: string) {
  return new Date(parse(iso)).getUTCDay()
}

export function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number) as [number, number]
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

/** Horarios de una semana a partir de `weekStart` (7 días), sin festivos, bloqueos ni ocupados. */
export function weekSlots(weekStart: string, input: Pick<ScheduleInput, "days" | "excludedDates" | "blocks" | "busy">): SlotRef[] {
  const excluded = new Set(input.excludedDates ?? [])
  const blocked = new Set((input.blocks ?? []).map((b) => `${b.date}|${b.field}`))
  const busy = new Set((input.busy ?? []).map((b) => `${b.date}|${b.time}|${b.field}`))
  const out: SlotRef[] = []
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i)
    if (excluded.has(date)) continue
    for (const day of input.days.filter((d) => d.weekday === weekdayOf(date))) {
      for (let k = 0; k < day.slots; k++) {
        const time = addMinutes(day.firstTime, k * day.slotMinutes)
        for (const field of day.fields) {
          if (blocked.has(`${date}|${field}`) || busy.has(`${date}|${time}|${field}`)) continue
          out.push({ date, time, field })
        }
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.field.localeCompare(b.field))
}

/** Horarios por semana sin excepciones: Σ (partidos por cancha × canchas) de cada día. */
export function slotsPerWeek(days: DaySchedule[]) {
  return days.reduce((n, d) => n + d.slots * d.fields.length, 0)
}

/**
 * Programa todas las jornadas: una jornada por semana.
 * Si una semana no alcanza (festivo, bloqueo), la jornada se recorre a la siguiente semana.
 * Dentro de cada jornada rota los horarios: a cada horario le toca el partido cuyos equipos menos han jugado a esa hora.
 */
export function scheduleSeason(input: ScheduleInput): ScheduleResult {
  const rounds = [...new Set(input.pairings.map((p) => p.round))].sort((a, b) => a - b)
  const maxWeeks = input.maxWeeks ?? rounds.length * 4 + 8
  const usage = new Map<string, Map<string, number>>()
  const use = (team: string, key: string) => usage.get(team)?.get(key) ?? 0
  const bump = (team: string, key: string) => {
    const m = usage.get(team) ?? new Map<string, number>()
    m.set(key, (m.get(key) ?? 0) + 1)
    usage.set(team, m)
  }

  const result: ScheduleResult = { matches: [], skippedWeeks: [], unscheduledRounds: [] }
  let week = input.startDate
  let weeksUsed = 0

  for (const round of rounds) {
    const games = input.pairings.filter((p) => p.round === round)
    let placed = false
    while (weeksUsed < maxWeeks) {
      const slots = weekSlots(week, input)
      weeksUsed++
      if (slots.length < games.length) {
        result.skippedWeeks.push({ weekStart: week, round, available: slots.length, needed: games.length })
        week = addDays(week, 7)
        continue
      }
      const pending = [...games]
      for (const slot of slots) {
        if (!pending.length) break
        const key = `${weekdayOf(slot.date)}|${slot.time}`
        const cost = (p: Pairing) => use(p.home, key) + use(p.away, key)
        let best = 0
        for (let i = 1; i < pending.length; i++) if (cost(pending[i]!) < cost(pending[best]!)) best = i
        const g = pending.splice(best, 1)[0]!
        bump(g.home, key)
        bump(g.away, key)
        result.matches.push({ ...g, ...slot })
      }
      week = addDays(week, 7)
      placed = true
      break
    }
    if (!placed) result.unscheduledRounds.push(round)
  }
  return result
}

/**
 * Conflictos al mover un partido (ROADMAP 5.2).
 * `others`: el resto de partidos de la sede y de la temporada, con su árbitro y equipos.
 */
export type MatchSlot = SlotRef & { id: string; round: number; home: string; away: string; refereeId?: string; venueId: string }

export type Conflict =
  | { kind: "cancha_ocupada"; with: string }
  | { kind: "cancha_bloqueada" }
  | { kind: "arbitro_ocupado"; with: string }
  | { kind: "equipo_mismo_dia"; with: string }
  | { kind: "fecha_excluida" }

export function moveConflicts(
  match: MatchSlot,
  others: MatchSlot[],
  ctx: { blocks?: { date: string; field: string; venueId: string }[]; excludedDates?: string[] } = {},
): Conflict[] {
  const out: Conflict[] = []
  for (const o of others) {
    if (o.id === match.id) continue
    const sameTime = o.date === match.date && o.time === match.time
    if (sameTime && o.field === match.field && o.venueId === match.venueId) out.push({ kind: "cancha_ocupada", with: o.id })
    if (sameTime && match.refereeId && o.refereeId === match.refereeId) out.push({ kind: "arbitro_ocupado", with: o.id })
    if (o.date === match.date && [o.home, o.away].some((t) => t === match.home || t === match.away)) out.push({ kind: "equipo_mismo_dia", with: o.id })
  }
  if (ctx.blocks?.some((b) => b.date === match.date && b.field === match.field && b.venueId === match.venueId)) out.push({ kind: "cancha_bloqueada" })
  if (ctx.excludedDates?.includes(match.date)) out.push({ kind: "fecha_excluida" })
  return out
}
