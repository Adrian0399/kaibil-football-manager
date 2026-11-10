import { UserPlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Team } from "@/components/demo/data"
import { Crest } from "@/components/sport/brand/crest"
import { ModalityBadge } from "@/components/sport/brand/badges"
import { FormChips } from "./form-chips"

type Props = {
  team: Team
  league: string
  modality: string
  coach: string
  position: number
  points: number
  form: ("G" | "E" | "P")[]
  canManage?: boolean
}

/** Encabezado de la página de un equipo. El fondo usa los colores del uniforme. */
export function TeamHeader({ team, league, modality, coach, position, points, form, canManage }: Props) {
  return (
    <header className="relative overflow-hidden rounded-2xl text-white" style={{ backgroundColor: team.primary }}>
      <div
        aria-hidden
        className="absolute inset-y-0 right-0 w-2/5"
        style={{ backgroundColor: team.secondary, clipPath: "polygon(35% 0, 100% 0, 100% 100%, 0 100%)", opacity: 0.9 }}
      />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/20 to-transparent" />
      <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
        <Crest initials={team.short} primary={team.primary} secondary={team.secondary} className="size-24 drop-shadow-lg sm:size-28" />
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <ModalityBadge modality={modality} />
            <span className="text-sm text-white/85">{league}</span>
          </div>
          <h2 className="font-display text-5xl leading-[0.9] font-black drop-shadow sm:text-6xl">{team.name}</h2>
          <p className="text-sm text-white/85">DT {coach}</p>
        </div>
        <div className="flex items-end gap-6 rounded-xl bg-black/35 px-5 py-3 backdrop-blur-sm">
          <div>
            <p className="text-xs text-white/70">Posición</p>
            <p className="font-display text-4xl leading-none font-black">{position}°</p>
          </div>
          <div>
            <p className="text-xs text-white/70">Puntos</p>
            <p className="font-display text-4xl leading-none font-black">{points}</p>
          </div>
          <div className="hidden sm:block">
            <p className="mb-1 text-xs text-white/70">Racha</p>
            <FormChips form={form} />
          </div>
        </div>
      </div>
      {canManage && (
        <Button size="sm" variant="secondary" className="absolute top-3 right-3">
          <UserPlusIcon /> Invitar jugador
        </Button>
      )}
    </header>
  )
}
