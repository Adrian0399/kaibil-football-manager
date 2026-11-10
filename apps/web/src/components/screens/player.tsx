"use client"

import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { PlayerIdCard } from "@/components/sport/players/player-id-card"
import { PlayerProfile } from "@/components/sport/players/player-profile"
import { leagueOf, myPlayerId, playerLeagueStats, playerProfile, teamsOfPlayer } from "@/lib/proto/selectors"
import { useProto } from "@/lib/proto/store"
import { Section, UrlTabs } from "./common"
import { NotFound } from "./shell"

const tabs = [
  { id: "perfil", label: "Perfil" },
  { id: "credencial", label: "Credencial" },
]

export function PlayerScreen() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { state } = useProto()
  const [teamIdx, setTeamIdx] = useState(0)
  const p = state.players[id]
  const profile = playerProfile(state, id)
  if (!p || !profile) return <NotFound what="este jugador" href="/ligas" label="Ver ligas" />

  const isMe = !!state.userId && myPlayerId(state) === id
  const tab = search.get("tab") ?? "perfil"
  const teams = teamsOfPlayer(state, id)
  const shown = teams[Math.min(teamIdx, teams.length - 1)]

  return (
    <div className="space-y-6">
      {teams[0] && (
        <Link href={`/equipos/${teams[0].id}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← {teams[0].name}
        </Link>
      )}

      {p.status === "suspendido" && (
        <NoticeBar tone="urgente">
          Suspendido: le {p.suspendedGames === 1 ? "falta 1 partido" : `faltan ${p.suspendedGames ?? 1} partidos`} por cumplir.
        </NoticeBar>
      )}
      {p.status === "pendiente" && <NoticeBar tone="info">Registro por validar: falta revisar su identificación antes de que pueda jugar.</NoticeBar>}

      <UrlTabs tabs={tabs} active={tab} onChange={(t) => router.replace(`/jugadores/${id}?tab=${t}`, { scroll: false })} />

      {tab === "perfil" && (
        <div className="space-y-8">
          <PlayerProfile player={profile} editable={isMe} />
          {teams.length > 1 && (
            <Section title="Por liga">
              <div className="grid gap-3 sm:grid-cols-2">
                {teams.map((t) => {
                  const s = playerLeagueStats(state, id, t.id)
                  return (
                    <Link key={t.id} href={`/equipos/${t.id}`} className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 hover:ring-brand">
                      <div className="flex items-center justify-between gap-2">
                        <TeamBadge team={t} size="md" />
                        <span className="text-xs text-muted-foreground">{leagueOf(state, t.leagueId)?.name}</span>
                      </div>
                      <dl className="grid grid-cols-4 gap-2 text-center">
                        {[
                          ["PJ", s.pj],
                          ["Goles", s.goles],
                          ["Amarillas", s.amarillas],
                          ["Rojas", s.rojas],
                        ].map(([label, v]) => (
                          <div key={label}>
                            <dd className="font-display text-3xl leading-none font-black tabular-nums">{v}</dd>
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
          {teams.length > 1 && (
            <div role="radiogroup" aria-label="Equipo" className="flex flex-wrap justify-center gap-2">
              {teams.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={t.id === shown.id}
                  onClick={() => setTeamIdx(i)}
                  className={cn("rounded-full px-3 py-1 text-sm", t.id === shown.id ? "bg-foreground text-background" : "ring-1 ring-foreground/15 hover:bg-muted")}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          <PlayerIdCard
            name={p.name}
            number={p.number}
            team={shown}
            league={leagueOf(state, shown.leagueId)?.name ?? ""}
            season={leagueOf(state, shown.leagueId)?.season ?? ""}
            playerId={p.id.toUpperCase()}
            birthDate={p.birthDate}
          />
          <p className="text-center text-sm text-muted-foreground">El árbitro escanea el código en el pase de lista. Una credencial por equipo.</p>
        </div>
      )}
    </div>
  )
}
