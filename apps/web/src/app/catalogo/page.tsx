import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { BellIcon, CalendarCheckIcon, CircleDollarSignIcon, RadioIcon, ShirtIcon, UsersIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  activity,
  bracket,
  calendarMatches,
  notifications,
  occupancy,
  payments,
  player,
  roster,
  scorers,
  suspensions,
  teams,
  teamSummaries,
  timeline,
  venues,
} from "@/components/demo/data"
import { ButtonsGallery, FeedbackGallery, FormsGallery, NavigationGallery, OverlaysGallery } from "@/components/catalog/base-gallery"
import { CatalogSection, Showcase } from "@/components/catalog/showcase"
import { AccountStatement } from "@/components/sport/admin/account-statement"
import { ActivityLog } from "@/components/sport/admin/activity-log"
import { CapacityMeter } from "@/components/sport/admin/capacity-meter"
import { EmptyState } from "@/components/sport/admin/empty-state"
import { LeagueForm } from "@/components/sport/admin/league-form"
import { NotificationList } from "@/components/sport/admin/notification-list"
import { StatTile } from "@/components/sport/admin/stat-tile"
import { ChampionBanner, LeagueHeroBanner, RegistrationBanner, ResultShareCard } from "@/components/sport/banners/banners"
import { NextMatchBanner } from "@/components/sport/banners/next-match-banner"
import { NoticeBar } from "@/components/sport/banners/notice-bar"
import { ModalityBadge, RoleBadge, SurfaceBadge } from "@/components/sport/brand/badges"
import { BrandSwitcher } from "@/components/sport/brand/brand-switcher"
import { Crest } from "@/components/sport/brand/crest"
import { Kit } from "@/components/sport/brand/kit"
import { TeamBadge } from "@/components/sport/brand/team-badge"
import { MatchCalendar } from "@/components/sport/calendar/match-calendar"
import { ScheduleEditor } from "@/components/sport/calendar/schedule-editor"
import { Bracket } from "@/components/sport/competition/bracket"
import { RoundSelector } from "@/components/sport/competition/round-selector"
import { StandingsTable, type StandingRow } from "@/components/sport/competition/standings-table"
import { SuspensionList } from "@/components/sport/competition/suspension-list"
import { TopScorers } from "@/components/sport/competition/top-scorers"
import { AppHeader } from "@/components/sport/layout/app-header"
import { BottomNav } from "@/components/sport/layout/bottom-nav"
import { ThemeToggle } from "@/components/sport/layout/theme-toggle"
import { CardIcon } from "@/components/sport/matches/card-icon"
import { MatchCard } from "@/components/sport/matches/match-card"
import { MatchReport } from "@/components/sport/matches/match-report"
import { MatchRow } from "@/components/sport/matches/match-row"
import { MatchStatusBadge, type MatchStatus } from "@/components/sport/matches/match-status-badge"
import { MatchTimeline } from "@/components/sport/matches/match-timeline"
import { Scoreboard } from "@/components/sport/matches/scoreboard"
import { PhotoFrame } from "@/components/sport/players/photo-frame"
import { PlayerCard } from "@/components/sport/players/player-card"
import { PlayerIdCard } from "@/components/sport/players/player-id-card"
import { PlayerProfile } from "@/components/sport/players/player-profile"
import { RosterList } from "@/components/sport/players/player-row"
import { PlayerStatusBadge } from "@/components/sport/players/player-status"
import { CheckInList } from "@/components/sport/referee/check-in-list"
import { QuickResultForm } from "@/components/sport/referee/quick-result-form"
import { RefereePad } from "@/components/sport/referee/referee-pad"
import { FormChips } from "@/components/sport/teams/form-chips"
import { LineupPitch } from "@/components/sport/teams/lineup-pitch"
import { TeamCard } from "@/components/sport/teams/team-card"
import { TeamHeader } from "@/components/sport/teams/team-header"
import { FieldCard } from "@/components/sport/venues/field-card"
import { FieldOccupancy } from "@/components/sport/venues/field-occupancy"
import { VenueCard } from "@/components/sport/venues/venue-card"

export const metadata: Metadata = {
  title: "Catálogo de componentes",
  description: "Todos los componentes de KaibilFootball con datos de ejemplo",
}

const S = "src/components/sport"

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
]

const lineup = roster
  .filter((p) => p.status !== "suspendido" && p.status !== "pendiente")
  .map((p) => ({ number: p.number, name: p.name.split(" ").slice(-1)[0] ?? p.name }))

const shortRoster = roster.map((p) => ({ number: p.number, name: p.name }))
const awayRoster = [1, 2, 3, 6, 8, 10, 14, 19].map((n) => ({ number: n, name: `Jugador ${n}` }))

const allStatuses: MatchStatus[] = ["programado", "en-vivo", "medio-tiempo", "penales", "finalizado", "validado", "suspendido", "reprogramado", "forfeit", "cancelado"]

type Entry = { id: string; title: string; description: string; file: string; demo: ReactNode; className?: string }
type Category = { id: string; title: string; description: string; entries: Entry[] }

const catalog: Category[] = [
  {
    id: "base",
    title: "Base",
    description: "Componentes genéricos de shadcn/ui ya conectados al color del dueño.",
    entries: [
      { id: "botones", title: "Botones e insignias", description: "Acciones principales, secundarias y destructivas. El texto del botón dice exactamente lo que pasa.", file: "src/components/ui/button.tsx", demo: <ButtonsGallery /> },
      { id: "formularios", title: "Formularios", description: "Campos de texto, selección, opciones, interruptores y rangos para configurar ligas y capturar datos.", file: "src/components/ui/*", demo: <FormsGallery /> },
      { id: "retroalimentacion", title: "Avisos y carga", description: "Alertas en página, barra de avance, esqueletos de carga y avisos flotantes (toasts).", file: "src/components/ui/alert.tsx", demo: <FeedbackGallery /> },
      { id: "capas", title: "Diálogos y menús", description: "Confirmaciones de acciones irreversibles, paneles laterales, menús contextuales y ayudas emergentes.", file: "src/components/ui/*", demo: <OverlaysGallery /> },
      { id: "navegacion-base", title: "Navegación y contenido", description: "Migas de pan, pestañas, secciones desplegables, paginación y avatares.", file: "src/components/ui/*", demo: <NavigationGallery /> },
    ],
  },
  {
    id: "identidad",
    title: "Identidad",
    description: "Escudos, uniformes y etiquetas que representan a equipos, ligas y usuarios.",
    entries: [
      { id: "tema", title: "Color del dueño", description: "Cinco temas. En producción se fija con NEXT_PUBLIC_BRAND; aquí se cambia para probar. También funciona ?brand=verde en la URL.", file: `${S}/brand/brand-switcher.tsx`, demo: <BrandSwitcher /> },
      {
        id: "escudo",
        title: "Escudo",
        description: "Escudo generado con los colores e iniciales del equipo, para cuando aún no sube el suyo.",
        file: `${S}/brand/crest.tsx`,
        demo: (
          <div className="flex flex-wrap items-end gap-4">
            {Object.values(teams).map((t, i) => (
              <Crest key={t.id} initials={t.short} primary={t.primary} secondary={t.secondary} title={t.name} className={["size-20", "size-16", "size-12", "size-10"][i % 4]} />
            ))}
          </div>
        ),
      },
      {
        id: "equipo-en-linea",
        title: "Equipo en línea",
        description: "Escudo con nombre en tres tamaños, para tablas, listas y menciones.",
        file: `${S}/brand/team-badge.tsx`,
        demo: (
          <div className="flex flex-col gap-3">
            <TeamBadge team={teams.tigres} size="lg" />
            <TeamBadge team={teams.leones} size="md" />
            <TeamBadge team={teams.halcones} size="sm" />
            <TeamBadge team={teams.pumas} size="md" short />
          </div>
        ),
      },
      {
        id: "uniforme",
        title: "Uniforme",
        description: "Jersey con los colores del equipo y cuatro patrones. Útil para elegir uniforme local y visitante, y evitar choques de color.",
        file: `${S}/brand/kit.tsx`,
        demo: (
          <div className="flex flex-wrap gap-4">
            <Kit primary={teams.tigres.primary} secondary="#ffffff" number={9} name="RAMÍREZ" />
            <Kit primary={teams.leones.primary} secondary={teams.leones.secondary} pattern="franjas" number={10} />
            <Kit primary="#ffffff" secondary={teams.atlNorte.primary} pattern="banda" number={7} numberColor="#111827" />
            <Kit primary={teams.galacticos.primary} secondary={teams.galacticos.secondary} pattern="mitades" number={1} />
          </div>
        ),
      },
      {
        id: "etiquetas",
        title: "Modalidad, superficie y rol",
        description: "Etiquetas para la modalidad de juego, el tipo de cancha y el rol de cada usuario.",
        file: `${S}/brand/badges.tsx`,
        demo: (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {["5v5", "6v6", "7v7", "9v9", "11v11"].map((m) => (
                <ModalityBadge key={m} modality={m} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <SurfaceBadge surface="sintetico" />
              <SurfaceBadge surface="natural" />
              <SurfaceBadge surface="cemento" />
              <SurfaceBadge surface="duela" />
            </div>
            <div className="flex flex-wrap gap-2">
              <RoleBadge role="admin" />
              <RoleBadge role="arbitro" />
              <RoleBadge role="dt" />
              <RoleBadge role="jugador" />
              <RoleBadge role="asistente" />
            </div>
          </div>
        ),
      },
    ],
  },
  {
    id: "jugadores",
    title: "Jugadores",
    description: "Perfil, fotos, credencial y listas de plantel.",
    entries: [
      { id: "perfil", title: "Perfil de jugador", description: "Portada con foto y dorsal, estadísticas de la temporada, últimos partidos y equipos en otras ligas.", file: `${S}/players/player-profile.tsx`, demo: <PlayerProfile player={player} editable />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      {
        id: "marco-foto",
        title: "Marco de foto",
        description: "Foto con corte diagonal, dorsal de fondo y escudo. Tres tamaños.",
        file: `${S}/players/photo-frame.tsx`,
        demo: (
          <div className="flex flex-wrap items-end gap-6 pb-3 pl-3">
            <PhotoFrame name="Luis Ángel Ramírez" number={9} team={teams.tigres} size="lg" />
            <PhotoFrame name="Marco Villegas" number={10} team={teams.leones} size="md" />
            <PhotoFrame name="Daniel Ortiz" number={7} team={teams.realBarrio} size="sm" />
          </div>
        ),
      },
      {
        id: "tarjeta-jugador",
        title: "Tarjeta de jugador",
        description: "Versión compacta para cuadrículas de plantel.",
        file: `${S}/players/player-card.tsx`,
        demo: (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {roster.slice(4, 8).map((p) => (
              <PlayerCard key={p.id} player={p} team={teams.tigres} />
            ))}
          </div>
        ),
      },
      {
        id: "plantel",
        title: "Plantel",
        description: "Jugadores agrupados por posición, con estado, goles y tarjetas. Los suspendidos se atenúan.",
        file: `${S}/players/player-row.tsx`,
        demo: (
          <div className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
            <RosterList players={roster} />
          </div>
        ),
      },
      {
        id: "estado-jugador",
        title: "Estado del jugador",
        description: "Activo, suspendido, lesionado o por validar. Define si puede alinear.",
        file: `${S}/players/player-status.tsx`,
        demo: (
          <div className="flex flex-wrap gap-4">
            <PlayerStatusBadge status="activo" />
            <PlayerStatusBadge status="suspendido" />
            <PlayerStatusBadge status="lesionado" />
            <PlayerStatusBadge status="pendiente" />
          </div>
        ),
      },
      {
        id: "credencial",
        title: "Credencial digital",
        description: "Carnet con QR que el árbitro escanea en el pase de lista para evitar suplantaciones. El QR de la maqueta es decorativo.",
        file: `${S}/players/player-id-card.tsx`,
        demo: <PlayerIdCard name="Luis Ángel Ramírez" number={9} team={teams.tigres} league="Liga Sabatina 7v7" season="Apertura 2026" playerId="KF-000913" birthDate="14/03/1999" />,
      },
    ],
  },
  {
    id: "equipos",
    title: "Equipos",
    description: "Tarjetas, encabezados, alineaciones y racha.",
    entries: [
      { id: "encabezado-equipo", title: "Encabezado de equipo", description: "Portada de la página del equipo con sus colores, posición, puntos y racha.", file: `${S}/teams/team-header.tsx`, demo: <TeamHeader team={teams.tigres} league="Liga Sabatina" modality="7v7" coach="Jorge Medina" position={1} points={22} form={["G", "G", "E", "G", "G"]} canManage />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      {
        id: "tarjeta-equipo",
        title: "Tarjeta de equipo",
        description: "Franja del uniforme, escudo, posición, puntos, diferencia de goles, racha y DT.",
        file: `${S}/teams/team-card.tsx`,
        demo: (
          <div className="grid gap-5 pt-2 sm:grid-cols-2 xl:grid-cols-3">
            {teamSummaries.map((t) => (
              <TeamCard key={t.team.id} data={t} />
            ))}
          </div>
        ),
      },
      {
        id: "alineacion",
        title: "Alineación",
        description: "Cancha con la formación del partido. Soporta formaciones de 5v5 a 11v11; el portero va en el color secundario.",
        file: `${S}/teams/lineup-pitch.tsx`,
        demo: (
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-medium">7v7, 1-3-2-1</p>
              <LineupPitch formation="7v7 1-3-2-1" players={lineup} className="max-w-xs" />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">11v11, 1-4-3-3</p>
              <LineupPitch
                formation="11v11 1-4-3-3"
                players={Array.from({ length: 11 }, (_, i) => ({ number: i + 1, name: ["Ochoa", "Sánchez", "Montes", "Vásquez", "Gallardo", "Álvarez", "Chávez", "Pineda", "Lozano", "Giménez", "Vega"][i] ?? "" }))}
                className="max-w-xs"
              />
            </div>
          </div>
        ),
      },
      {
        id: "racha",
        title: "Racha",
        description: "Últimos resultados: ganado, empatado, perdido. El más reciente a la derecha.",
        file: `${S}/teams/form-chips.tsx`,
        demo: <FormChips form={["G", "E", "P", "G", "G"]} />,
      },
    ],
  },
  {
    id: "partidos",
    title: "Partidos",
    description: "Marcadores, estados, eventos y cédula arbitral.",
    entries: [
      { id: "marcador", title: "Marcador en vivo", description: "Marcador grande para la página del partido, con reloj y periodo.", file: `${S}/matches/scoreboard.tsx`, demo: <Scoreboard home={teams.tigres} away={teams.leones} homeGoals={3} awayGoals={1} status="en-vivo" clock="47:12" period="2T" league="Liga Sabatina 7v7, jornada 10" field="Cancha 1, Complejo Las TKT" /> },
      {
        id: "tarjeta-partido",
        title: "Tarjeta de partido",
        description: "Resumen del partido en vivo, finalizado o por jugar.",
        file: `${S}/matches/match-card.tsx`,
        demo: (
          <div className="grid gap-4 sm:grid-cols-3">
            <MatchCard home={teams.tigres} away={teams.leones} homeGoals={2} awayGoals={1} status="en-vivo" minute={34} time="18:00" field="Cancha 1, Las TKT" />
            <MatchCard home={teams.realBarrio} away={teams.depSur} homeGoals={0} awayGoals={0} status="finalizado" time="17:00" field="Cancha 2, Las TKT" />
            <MatchCard home={teams.halcones} away={teams.atlNorte} status="programado" time="19:00" field="Cancha 3, Las TKT" />
          </div>
        ),
      },
      {
        id: "fila-partido",
        title: "Fila de partido",
        description: "Versión compacta para listas de jornada. El perdedor se atenúa.",
        file: `${S}/matches/match-row.tsx`,
        demo: (
          <div className="divide-y overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            <MatchRow home={teams.tigres} away={teams.halcones} homeGoals={4} awayGoals={0} status="validado" time="17:00" field="Cancha 1" />
            <MatchRow home={teams.leones} away={teams.galacticos} homeGoals={1} awayGoals={1} status="en-vivo" minute={38} time="18:00" field="Cancha 2" />
            <MatchRow home={teams.pumas} away={teams.depSur} status="reprogramado" time="20:00" field="Cancha 3" />
          </div>
        ),
      },
      {
        id: "estado-partido",
        title: "Estado del partido",
        description: "Todos los estados del flujo del partido, incluidos suspendido, reprogramado y no presentado.",
        file: `${S}/matches/match-status-badge.tsx`,
        demo: (
          <div className="flex flex-wrap gap-2">
            {allStatuses.map((s) => (
              <MatchStatusBadge key={s} status={s} minute={s === "en-vivo" ? 34 : undefined} />
            ))}
          </div>
        ),
      },
      {
        id: "linea-tiempo",
        title: "Línea de tiempo",
        description: "Goles, tarjetas y cambios por minuto. Local a la izquierda, visita a la derecha.",
        file: `${S}/matches/match-timeline.tsx`,
        demo: (
          <div className="mx-auto max-w-xl rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
            <MatchTimeline events={timeline} />
          </div>
        ),
      },
      {
        id: "tarjetas",
        title: "Tarjetas disciplinarias",
        description: "Amarilla, roja y azul (expulsión temporal en fútbol rápido).",
        file: `${S}/matches/card-icon.tsx`,
        demo: (
          <div className="flex gap-4">
            <CardIcon color="amarilla" className="h-7 w-5" />
            <CardIcon color="roja" className="h-7 w-5" />
            <CardIcon color="azul" className="h-7 w-5" />
          </div>
        ),
      },
      {
        id: "cedula",
        title: "Cédula arbitral",
        description: "Acta oficial: goles, tarjetas, firmas de capitanes y observaciones.",
        file: `${S}/matches/match-report.tsx`,
        demo: (
          <MatchReport
            league="Liga Sabatina 7v7"
            round="jornada 9"
            date="7 de noviembre"
            field="Cancha 1"
            referee="Carlos Ruiz"
            home={{ team: teams.tigres, goals: 4, scorers: ["L. Ramírez (3)", "J. Soto"], yellow: ["H. Lozano"], red: [], signed: true }}
            away={{ team: teams.halcones, goals: 0, scorers: [], yellow: ["P. Salas", "D. Ibarra"], red: ["D. Ibarra"], signed: false }}
            notes="El partido inició 10 minutos tarde por lluvia. D. Ibarra expulsado por agresión verbal al árbitro."
          />
        ),
      },
    ],
  },
  {
    id: "competicion",
    title: "Competición",
    description: "Tabla, jornadas, liguilla, goleo y sanciones.",
    entries: [
      { id: "selector-jornada", title: "Selector de jornada", description: "Navega la tabla y los partidos jornada a jornada. Las jornadas jugadas se distinguen de las pendientes.", file: `${S}/competition/round-selector.tsx`, demo: <RoundSelector total={15} current={9} played={9} /> },
      { id: "tabla", title: "Tabla de posiciones", description: "Puntos, goles y racha, con zonas de liguilla y descenso configurables. En móvil oculta columnas secundarias.", file: `${S}/competition/standings-table.tsx`, demo: <StandingsTable rows={standings} qualify={8} relegate={2} /> },
      { id: "liguilla", title: "Liguilla", description: "Cuadro de cuartos, semifinales y final, con siembra y penales. El partido pendiente se resalta.", file: `${S}/competition/bracket.tsx`, demo: <Bracket rounds={bracket} /> },
      { id: "goleo", title: "Tabla de goleo", description: "Líder destacado con foto y el resto en lista.", file: `${S}/competition/top-scorers.tsx`, demo: <div className="max-w-xl"><TopScorers scorers={scorers} /></div> },
      { id: "suspendidos", title: "Suspendidos", description: "Jugadores que no pueden jugar la próxima jornada y cuántos partidos les faltan.", file: `${S}/competition/suspension-list.tsx`, demo: <div className="max-w-xl"><SuspensionList items={suspensions} /></div> },
    ],
  },
  {
    id: "calendario",
    title: "Calendario",
    description: "Fechas de juego y configuración de horarios.",
    entries: [
      { id: "calendario-mensual", title: "Calendario mensual", description: "Días con partidos marcados y la lista de partidos del día elegido.", file: `${S}/calendar/match-calendar.tsx`, demo: <MatchCalendar matches={calendarMatches} initialDate="2026-11-14" /> },
      { id: "horarios", title: "Configuración de horarios", description: "Días, hora de inicio, duración, partidos por cancha y canchas. Avisa si la jornada no cabe.", file: `${S}/calendar/schedule-editor.tsx`, demo: <ScheduleEditor teams={16} /> },
    ],
  },
  {
    id: "sedes",
    title: "Sedes y canchas",
    description: "Lugares de juego y su ocupación.",
    entries: [
      {
        id: "sede",
        title: "Sede",
        description: "Plano de canchas, dirección, horario, servicios y botón para llegar.",
        file: `${S}/venues/venue-card.tsx`,
        demo: (
          <div className="grid gap-5 sm:grid-cols-2">
            {venues.map((v) => (
              <VenueCard key={v.id} venue={v} />
            ))}
          </div>
        ),
      },
      {
        id: "cancha",
        title: "Cancha",
        description: "Superficie, modalidades compatibles, iluminación y techo.",
        file: `${S}/venues/field-card.tsx`,
        demo: (
          <div className="grid gap-3 sm:grid-cols-2">
            {[...(venues[0]?.fields ?? []), ...(venues[1]?.fields ?? [])].map((f) => (
              <FieldCard key={f.id} field={f} />
            ))}
          </div>
        ),
      },
      { id: "ocupacion", title: "Ocupación de canchas", description: "El caso de Las TKT: 4 canchas, 2 ligas por día, 4 partidos por cancha. Muestra los horarios libres.", file: `${S}/venues/field-occupancy.tsx`, demo: <FieldOccupancy {...occupancy} /> },
    ],
  },
  {
    id: "arbitro",
    title: "Árbitro",
    description: "Herramientas para registrar el partido rápido, en vivo o al final.",
    entries: [
      { id: "registro-vivo", title: "Registro en vivo", description: "Un evento en dos toques: tipo de evento y jugador. Botón para deshacer.", file: `${S}/referee/referee-pad.tsx`, demo: <div className="max-w-md"><RefereePad /></div> },
      { id: "captura-rapida", title: "Captura rápida al final", description: "Marcador, goleadores y tarjetas en una sola pantalla, para cuando no hubo tiempo de registrar en vivo.", file: `${S}/referee/quick-result-form.tsx`, demo: <QuickResultForm home={teams.tigres} away={teams.leones} homeRoster={shortRoster} awayRoster={awayRoster} /> },
      { id: "pase-lista", title: "Pase de lista", description: "Confirma quién juega. Suspendidos y jugadores por validar quedan bloqueados.", file: `${S}/referee/check-in-list.tsx`, demo: <div className="max-w-md"><CheckInList players={roster} minPlayers={5} /></div> },
    ],
  },
  {
    id: "administracion",
    title: "Administración",
    description: "Panel del dueño: indicadores, cupos, pagos, bitácora y avisos.",
    entries: [
      {
        id: "indicadores",
        title: "Indicadores",
        description: "Números clave del día para el administrador.",
        file: `${S}/admin/stat-tile.tsx`,
        demo: (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Partidos hoy" value={16} note="2 ligas, 4 canchas" icon={CalendarCheckIcon} tone="brand" />
            <StatTile label="En vivo" value={4} note="Cancha 1 a 4" icon={RadioIcon} />
            <StatTile label="Equipos activos" value={58} note="En 5 ligas" icon={ShirtIcon} />
            <StatTile label="Cédulas sin cerrar" value={3} note="De la jornada 9" icon={BellIcon} tone="alert" />
          </div>
        ),
      },
      {
        id: "cupos",
        title: "Cupos",
        description: "Lugares ocupados de una temporada. Cada casilla es un equipo.",
        file: `${S}/admin/capacity-meter.tsx`,
        demo: (
          <div className="grid gap-6 sm:grid-cols-2">
            <CapacityMeter taken={12} total={16} />
            <CapacityMeter taken={10} total={10} label="Liga Rápida 6v6" />
          </div>
        ),
      },
      { id: "estado-cuenta", title: "Estado de cuenta", description: "Inscripción, arbitrajes y multas de un equipo, con saldo pendiente.", file: `${S}/admin/account-statement.tsx`, demo: <div className="max-w-md"><AccountStatement team="Tigres FC" items={payments} /></div> },
      { id: "bitacora", title: "Bitácora", description: "Quién cambió qué y cuándo. Toda corrección de resultado queda registrada.", file: `${S}/admin/activity-log.tsx`, demo: <ActivityLog items={activity} /> },
      { id: "notificaciones", title: "Notificaciones", description: "Recordatorios, cambios de horario y resultados. Las no leídas se resaltan.", file: `${S}/admin/notification-list.tsx`, demo: <div className="max-w-md"><NotificationList items={notifications} /></div> },
      {
        id: "vacio",
        title: "Estado vacío",
        description: "Explica qué falta y ofrece la acción para resolverlo.",
        file: `${S}/admin/empty-state.tsx`,
        demo: (
          <div className="grid gap-4 sm:grid-cols-2">
            <EmptyState icon={UsersIcon} title="Aún no hay equipos" description="Invita a los directores técnicos o inscribe equipos para generar el calendario." action={<Button>Inscribir equipo</Button>} />
            <EmptyState icon={CircleDollarSignIcon} title="Sin pagos pendientes" description="Todos los equipos están al corriente." />
          </div>
        ),
      },
      { id: "nueva-liga", title: "Formulario de liga", description: "Configuración básica de una liga nueva.", file: `${S}/admin/league-form.tsx`, demo: <div className="max-w-2xl"><LeagueForm /></div> },
    ],
  },
  {
    id: "navegacion",
    title: "Navegación y banners",
    description: "Estructura de la app y piezas de comunicación.",
    entries: [
      { id: "barra-superior", title: "Barra superior", description: "Logo del dueño, navegación, notificaciones y menú del usuario con sus roles. En móvil el menú se abre como panel lateral.", file: `${S}/layout/app-header.tsx`, demo: <AppHeader owner="Las TKT" user="Adrián Olvera" roles={["admin", "dt"]} /> },
      { id: "navegacion-movil", title: "Navegación móvil", description: "Barra inferior para teléfonos, con acceso directo a partidos en vivo.", file: `${S}/layout/bottom-nav.tsx`, demo: <BottomNav className="mx-auto max-w-sm" /> },
      { id: "modo-oscuro", title: "Modo claro y oscuro", description: "Alterna el tema. Por defecto sigue la configuración del dispositivo.", file: `${S}/layout/theme-toggle.tsx`, demo: <ThemeToggle /> },
      {
        id: "aviso",
        title: "Barra de aviso",
        description: "Mensaje para toda la liga: lluvia, reprogramaciones, pagos.",
        file: `${S}/banners/notice-bar.tsx`,
        demo: (
          <div className="space-y-2">
            <NoticeBar tone="clima">Por lluvia, los partidos de las 17:00 pasan a las 19:00.</NoticeBar>
            <NoticeBar tone="urgente" action={<Button size="sm" variant="outline" className="border-current bg-transparent">Pagar</Button>}>
              Tigres FC tiene un saldo vencido de $200.
            </NoticeBar>
            <NoticeBar>El reglamento del Clausura 2027 ya está disponible.</NoticeBar>
          </div>
        ),
      },
      { id: "proximo-partido", title: "Próximo partido", description: "Cuenta regresiva para el inicio del jugador o del DT.", file: `${S}/banners/next-match-banner.tsx`, demo: <NextMatchBanner home={teams.tigres} away={teams.leones} day="Sábado 14 de noviembre" time="17:00" field="Cancha 1, Las TKT" countdown={{ days: 3, hours: 16, minutes: 42 }} />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      { id: "portada-liga", title: "Portada de liga", description: "Nombre de la liga, jornada y partido destacado sobre franjas de pasto.", file: `${S}/banners/banners.tsx`, demo: <LeagueHeroBanner league="Liga Sabatina 7v7" season="Apertura 2026" round="Jornada 10, sábado 14 de noviembre" match={{ home: teams.tigres, away: teams.leones, time: "17:00", field: "Cancha 1, Las TKT" }} />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      { id: "inscripciones", title: "Inscripciones abiertas", description: "Lugares disponibles y fecha de cierre.", file: `${S}/banners/banners.tsx`, demo: <RegistrationBanner season="Clausura 2027" taken={12} total={16} deadline="15 de diciembre" />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      { id: "campeon", title: "Campeón", description: "Campeón, subcampeón y tercer lugar al cerrar la liguilla.", file: `${S}/banners/banners.tsx`, demo: <ChampionBanner team={teams.tigres} season="Clausura 2026" runnerUp="Leones" third="Real Barrio" />, className: "p-0 sm:p-0 bg-transparent ring-0 [background-image:none]" },
      { id: "compartir", title: "Resultado para compartir", description: "Imagen cuadrada para WhatsApp e Instagram.", file: `${S}/banners/banners.tsx`, demo: <ResultShareCard league="Liga Sabatina 7v7" round="Jornada 9" home={teams.tigres} away={teams.halcones} homeGoals={4} awayGoals={0} scorers={{ home: ["L. Ramírez 12'", "L. Ramírez 31'", "J. Soto 40'", "L. Ramírez 47'"], away: [] }} /> },
    ],
  },
]

const total = catalog.reduce((n, c) => n + c.entries.length, 0)

export default function CatalogPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4">
      <header className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-3xl leading-none font-black">Catálogo</h1>
          <span className="text-sm text-muted-foreground">{total} fichas en {catalog.length} categorías</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/laboratorio" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Laboratorio
          </Link>
          <Link href="/inicio" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            Prototipo
          </Link>
          <BrandSwitcher />
          <ThemeToggle />
        </div>
      </header>

      {/* Índice en móvil */}
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 py-3 lg:hidden" aria-label="Categorías">
        {catalog.map((c) => (
          <a key={c.id} href={`#${c.id}`} className="shrink-0 rounded-full bg-muted px-3 py-1 text-sm font-medium">
            {c.title}
          </a>
        ))}
      </nav>

      <div className="flex gap-10 py-6 lg:py-10">
        {/* Índice en escritorio */}
        <aside className="sticky top-20 hidden max-h-[calc(100vh-6rem)] w-52 shrink-0 overflow-y-auto pb-10 lg:block">
          <nav aria-label="Componentes" className="space-y-5">
            {catalog.map((c) => (
              <div key={c.id}>
                <a href={`#${c.id}`} className="font-display text-lg font-bold hover:text-brand">
                  {c.title}
                </a>
                <ul className="mt-1 space-y-0.5 border-l pl-3">
                  {c.entries.map((e) => (
                    <li key={e.id}>
                      <a href={`#${e.id}`} className="block py-0.5 text-sm text-muted-foreground hover:text-foreground">
                        {e.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 space-y-20">
          {catalog.map((c) => (
            <CatalogSection key={c.id} id={c.id} title={c.title} description={c.description}>
              {c.entries.map((e) => (
                <Showcase key={e.id} id={e.id} title={e.title} description={e.description} file={e.file} className={e.className}>
                  {e.demo}
                </Showcase>
              ))}
            </CatalogSection>
          ))}
        </main>
      </div>
    </div>
  )
}
