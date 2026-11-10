import Link from "next/link"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { calendarMatches, player, scorers, teams, teamSummaries } from "@/components/demo/data"
import { LeagueForm } from "@/components/sport/admin/league-form"
import { MatchCard, type MatchCardProps } from "@/components/sport/matches/match-card"
import { RefereePad } from "@/components/sport/referee/referee-pad"
import { StandingsTable, type StandingRow } from "@/components/sport/competition/standings-table"
import { ThemeToggle } from "@/components/sport/layout/theme-toggle"
import { ChampionBanner, LeagueHeroBanner, RegistrationBanner, ResultShareCard } from "@/components/sport/banners/banners"
import { BrandSwitcher } from "@/components/sport/brand/brand-switcher"
import { MatchCalendar } from "@/components/sport/calendar/match-calendar"
import { PhotoFrame } from "@/components/sport/players/photo-frame"
import { PlayerProfile } from "@/components/sport/players/player-profile"
import { TeamCard } from "@/components/sport/teams/team-card"
import { TopScorers } from "@/components/sport/competition/top-scorers"

const matches: MatchCardProps[] = [
  { home: teams.tigres, away: teams.leones, homeGoals: 2, awayGoals: 1, status: "en-vivo", minute: 34, time: "18:00", field: "Cancha 1, Las TKT" },
  { home: teams.realBarrio, away: teams.depSur, homeGoals: 0, awayGoals: 0, status: "finalizado", time: "17:00", field: "Cancha 2, Las TKT" },
  { home: teams.halcones, away: teams.atlNorte, status: "programado", time: "19:00", field: "Cancha 3, Las TKT" },
]

const standings: StandingRow[] = [
  { team: "Tigres FC", pj: 9, pg: 7, pe: 1, pp: 1, gf: 24, gc: 9, form: ["G", "G", "E", "G", "G"] },
  { team: "Leones", pj: 9, pg: 6, pe: 2, pp: 1, gf: 19, gc: 8, form: ["G", "E", "G", "G", "P"] },
  { team: "Real Barrio", pj: 9, pg: 6, pe: 1, pp: 2, gf: 21, gc: 12, form: ["P", "G", "G", "E", "G"] },
  { team: "Deportivo Sur", pj: 9, pg: 5, pe: 2, pp: 2, gf: 17, gc: 11, form: ["E", "G", "P", "G", "G"] },
  { team: "Halcones", pj: 9, pg: 5, pe: 0, pp: 4, gf: 15, gc: 14, form: ["G", "P", "G", "P", "G"] },
  { team: "Atlético Norte", pj: 9, pg: 4, pe: 2, pp: 3, gf: 14, gc: 13, form: ["E", "P", "G", "G", "E"] },
  { team: "Galácticos", pj: 9, pg: 4, pe: 1, pp: 4, gf: 16, gc: 16, form: ["P", "G", "E", "P", "G"] },
  { team: "Pumas Kaibil", pj: 9, pg: 3, pe: 3, pp: 3, gf: 12, gc: 13, form: ["E", "E", "G", "P", "E"] },
  { team: "Rayos", pj: 9, pg: 3, pe: 1, pp: 5, gf: 11, gc: 17, form: ["P", "G", "P", "E", "P"] },
  { team: "Cometas", pj: 9, pg: 2, pe: 2, pp: 5, gf: 10, gc: 18, form: ["P", "E", "P", "G", "P"] },
  { team: "Toros", pj: 9, pg: 1, pe: 2, pp: 6, gf: 8, gc: 20, form: ["P", "P", "E", "P", "G"] },
  { team: "Venados", pj: 9, pg: 0, pe: 1, pp: 8, gf: 5, gc: 21, form: ["P", "P", "P", "E", "P"] },
]

const tabs = [
  { id: "jugador", label: "Jugador" },
  { id: "equipos", label: "Equipos" },
  { id: "calendario", label: "Calendario" },
  { id: "banners", label: "Banners" },
  { id: "partidos", label: "Partidos" },
  { id: "tabla", label: "Tabla" },
  { id: "arbitro", label: "Árbitro" },
  { id: "liga", label: "Nueva liga" },
]

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-0.5">
      <h2 className="font-display text-3xl font-extrabold">{children}</h2>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}

export default function UiLabPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-none font-black">Laboratorio de UI</h1>
          <p className="text-sm text-muted-foreground">Elige el color de la liga para ver cómo cambia cada componente.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/inicio" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-brand-contrast hover:opacity-90">
            Abrir prototipo
          </Link>
          <Link href="/catalogo" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            Ver catálogo completo
          </Link>
          <BrandSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <LeagueHeroBanner
        league="Liga Sabatina 7v7"
        season="Apertura 2026"
        round="Jornada 10, sábado 14 de noviembre"
        match={{ home: teams.tigres, away: teams.leones, time: "17:00", field: "Cancha 1, Las TKT" }}
      />

      <Tabs defaultValue="jugador">
        <div className="-mx-4 overflow-x-auto px-4">
          <TabsList>
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="px-3">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="jugador" className="space-y-8 pt-4">
          <PlayerProfile player={player} editable />
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
            <div className="space-y-4">
              <SectionTitle hint="Tres tamaños, con dorsal y escudo del equipo">Marco de foto</SectionTitle>
              <div className="flex flex-wrap items-end gap-6 pb-4 pl-4">
                <PhotoFrame name="Luis Ángel Ramírez" number={9} team={teams.tigres} size="lg" />
                <PhotoFrame name="Marco Villegas" number={10} team={teams.leones} size="md" />
                <PhotoFrame name="Daniel Ortiz" number={7} team={teams.realBarrio} size="sm" />
              </div>
            </div>
            <div className="space-y-4">
              <SectionTitle>Goleadores</SectionTitle>
              <TopScorers scorers={scorers} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="equipos" className="space-y-4 pt-4">
          <SectionTitle hint="La franja superior usa los colores del uniforme de cada equipo">Equipos</SectionTitle>
          <div className="grid gap-6 pt-2 sm:grid-cols-2 lg:grid-cols-4">
            {teamSummaries.map((t) => (
              <TeamCard key={t.team.id} data={t} />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="calendario" className="space-y-4 pt-4">
          <SectionTitle hint="Elige un día para ver sus partidos">Calendario</SectionTitle>
          <MatchCalendar matches={calendarMatches} initialDate="2026-11-14" />
        </TabsContent>

        <TabsContent value="banners" className="space-y-8 pt-4">
          <RegistrationBanner season="Clausura 2027" taken={12} total={16} deadline="15 de diciembre" />
          <ChampionBanner team={teams.tigres} season="Clausura 2026" runnerUp="Leones" third="Real Barrio" />
          <div className="space-y-4">
            <SectionTitle hint="Formato cuadrado para WhatsApp e Instagram">Resultado para compartir</SectionTitle>
            <ResultShareCard
              league="Liga Sabatina 7v7"
              round="Jornada 9"
              home={teams.tigres}
              away={teams.halcones}
              homeGoals={4}
              awayGoals={0}
              scorers={{ home: ["L. Ramírez 12'", "L. Ramírez 31'", "J. Soto 40'", "L. Ramírez 47'"], away: [] }}
            />
          </div>
        </TabsContent>

        <TabsContent value="partidos" className="space-y-4 pt-4">
          <SectionTitle>Jornada 10</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <MatchCard key={m.home.id} {...m} />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="tabla" className="space-y-4 pt-4">
          <SectionTitle>Tabla de posiciones, jornada 9</SectionTitle>
          <StandingsTable rows={standings} qualify={8} relegate={2} />
        </TabsContent>

        <TabsContent value="arbitro" className="pt-4">
          <div className="mx-auto max-w-md">
            <RefereePad />
          </div>
        </TabsContent>

        <TabsContent value="liga" className="pt-4">
          <div className="mx-auto max-w-2xl">
            <LeagueForm />
          </div>
        </TabsContent>
      </Tabs>

      <footer className="border-t pt-6 text-center text-xs text-muted-foreground">
        Todos los datos son de ejemplo.
      </footer>
    </main>
  )
}
