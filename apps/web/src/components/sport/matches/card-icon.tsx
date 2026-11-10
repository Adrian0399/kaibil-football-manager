import { cn } from "@/lib/utils"

const colors = {
  amarilla: "bg-yellow-400",
  roja: "bg-red-600",
  azul: "bg-blue-600",
}

/** Tarjeta disciplinaria. La azul es expulsión temporal (fútbol rápido). */
export function CardIcon({ color, className }: { color: keyof typeof colors; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`Tarjeta ${color}`}
      className={cn("inline-block h-3.5 w-2.5 rotate-6 rounded-[2px] shadow-sm ring-1 ring-black/10", colors[color], className)}
    />
  )
}
