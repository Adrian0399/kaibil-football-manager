"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { MatchRow } from "@/components/sport/matches/match-row"
import { leagueOf, liveMinute } from "@/lib/proto/selectors"
import { useNow, useProto } from "@/lib/proto/store"
import type { MatchRec } from "@/lib/proto/types"

/** Fila de partido enlazada a su página, con minuto en vivo. */
export function LinkedMatchRow({ match, href }: { match: MatchRec; href?: string }) {
  const { state } = useProto()
  const now = useNow(15_000)
  const league = leagueOf(state, match.leagueId)
  const started = match.status !== "programado" && match.status !== "reprogramado"
  return (
    <Link href={href ?? `/partidos/${match.id}`} className="block">
      <MatchRow
        home={state.teams[match.homeId]!}
        away={state.teams[match.awayId]!}
        homeGoals={started ? match.homeGoals : undefined}
        awayGoals={started ? match.awayGoals : undefined}
        status={match.status}
        minute={match.status === "en-vivo" ? liveMinute(match, league, now) : undefined}
        time={match.time}
        field={match.field}
      />
    </Link>
  )
}

export function MatchList({ matches, empty, hrefFor }: { matches: MatchRec[]; empty?: ReactNode; hrefFor?: (m: MatchRec) => string }) {
  if (!matches.length) return <>{empty}</>
  return (
    <div className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      {matches.map((m) => (
        <LinkedMatchRow key={m.id} match={m} href={hrefFor?.(m)} />
      ))}
    </div>
  )
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Pestañas simples enlazadas a la URL (?tab=), para poder compartir el enlace. */
export function UrlTabs({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <div role="tablist" className="inline-flex gap-1 border-b">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={t.id === active}
            onClick={() => onChange(t.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              t.id === active ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}
