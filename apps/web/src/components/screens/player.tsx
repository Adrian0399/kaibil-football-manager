"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { PlayerIdCard } from "@/components/sport/players/player-id-card"
import { PlayerProfile } from "@/components/sport/players/player-profile"
import { fileUrl } from "@/lib/api/client"
import { useApi } from "@/lib/api/hooks"
import type { PlayerDetail } from "@/lib/api/types"
import { Section, UrlTabs } from "./common"
import { NotFound, Query } from "./shell"

const POS: Record<string, string> = { POR: "Portero", DEF: "Defensa", MED: "Medio", DEL: "Delantero" }
const FOOT: Record<string, "Derecha" | "Izquierda" | "Ambas"> = { derecha: "Derecha", izquierda: "Izquierda", ambas: "Ambas" }
const tabs = [
  { id: "perfil", label: "Perfil" },
  { id: "credencial", label: "Credencial" },
]

function age(birth: string) {
  const [y, m, d] = birth.split("-").map(Number) as [number, number, number]
  const now = new Date()
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0)
}

export function PlayerScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const [teamIdx, setTeamIdx] = useState(0)
  const q = useApi<PlayerDetail>(["player", id], `/players/${id}`)
  const tab = search.get("tab") ?? "perfil"

  return (
    <Query q={q} notFound={<NotFound what="este jugador" href="/ligas" label="Ver ligas" />}>
      {(p) => {
        const main = p.teams[0]
        const total = p.stats.reduce((a, x) => ({ pj: a.pj + x.pj, goles: a.goles + x.goals, asistencias: a.asistencias + x.assists, amarillas: a.amarillas + x.yellow, rojas: a.rojas + x.red, mvp: a.mvp + x.mvp }), { pj: 0, goles: 0, asistencias: 0, amarillas: 0, rojas: 0, mvp: 0 })
        const shown = p.teams[Math.min(teamIdx, p.teams.length - 1)]
        const status = p.teams.map((t) => t.status)
        return (
          <div className="space-y-6">
            {main && (
              <Link href={`/equipos/${main.teamId}`} className="text-sm text-muted-foreground hover:text-foreground">
                ← {main.team}
              </Link>
            )}
            {status.includes("suspendido") && <NoticeBar tone="urgente">Suspendido: no puede jugar hasta cumplir su sanción.</NoticeBar>}
            {status.includes("pendiente") && <NoticeBar tone="info">Registro por validar: el administrador revisa su foto e identificación antes de su primer partido.</NoticeBar>}
            <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/jugadores/${id}?tab=${t}`, { scroll: false })} />

            {tab === "perfil" && (
              <div className="space-y-8">
                <PlayerProfile
                  editable={false}
                  player={{
                    name: p.name,
                    nickname: p.nickname ?? undefined,
                    position: POS[p.position ?? ""] ?? "Jugador",
                    number: main?.number ?? 0,
                    foot: p.foot ? FOOT[p.foot] : undefined,
                    age: p.birthDate ? age(p.birthDate) : undefined,
                    photo: fileUrl(p.photoUrl),
                    stats: total,
                    teams: p.teams.map((t) => ({ team: { id: t.teamId, name: t.team, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor }, league: t.league, number: t.number, position: POS[p.position ?? ""] ?? "" })),
                    lastMatches: p.stats[0]?.last ?? [],
                  }}
                />
                {p.teams.length > 1 && (
                  <Section title="Por liga">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {p.teams.map((t) => {
                        const s = p.stats.find((x) => x.seasonTeamId === t.seasonTeamId)
                        return (
                          <Link key={t.seasonTeamId} href={`/equipos/${t.teamId}`} className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                            <div className="flex items-center justify-between gap-2">
                              <TeamBadge team={{ id: t.teamId, name: t.team, short: t.short, primary: t.primaryColor, secondary: t.secondaryColor }} size="md" />
                              <span className="text-xs text-muted-foreground">{t.league}</span>
                            </div>
                            <dl className="grid grid-cols-4 gap-2 text-center">
                              {(
                                [
                                  ["PJ", s?.pj],
                                  ["Goles", s?.goals],
                                  ["Amarillas", s?.yellow],
                                  ["Rojas", s?.red],
                                ] as const
                              ).map(([label, v]) => (
                                <div key={label}>
                                  <dd className="font-display text-3xl leading-none font-black tabular-nums">{v ?? 0}</dd>
                                  <dt className="text-xs text-muted-foreground">{label}</dt>
                                </div>
                              ))}
                            </dl>
                          </Link>
                        )
                      })}
                    </div>
                  </Section>
                )}
              </div>
            )}

            {tab === "credencial" && shown && (
              <div className="mx-auto max-w-md space-y-4">
                {p.teams.length > 1 && (
                  <div role="radiogroup" aria-label="Equipo" className="flex flex-wrap justify-center gap-2">
                    {p.teams.map((t, i) => (
                      <button key={t.seasonTeamId} type="button" role="radio" aria-checked={t.seasonTeamId === shown.seasonTeamId} onClick={() => setTeamIdx(i)} className={cn("rounded-full px-3 py-1 text-sm", t.seasonTeamId === shown.seasonTeamId ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}>
                        {t.team}
                      </button>
                    ))}
                  </div>
                )}
                <PlayerIdCard name={p.name} number={shown.number} team={{ id: shown.teamId, name: shown.team, short: shown.short, primary: shown.primaryColor, secondary: shown.secondaryColor }} league={shown.league} season={shown.season} playerId={p.id.slice(-8).toUpperCase()} birthDate={p.birthDate ? p.birthDate.split("-").reverse().join("/") : "—"} />
                <p className="text-center text-sm text-muted-foreground">El árbitro la usa en el pase de lista. Una credencial por equipo.</p>
              </div>
            )}
          </div>
        )
      }}
    </Query>
  )
}
