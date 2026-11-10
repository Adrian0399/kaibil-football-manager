import { cn } from "@/lib/utils"

type Result = "G" | "E" | "P"

const styles: Record<Result, string> = {
  G: "bg-emerald-600 text-white",
  E: "bg-muted-foreground/30 text-foreground",
  P: "bg-red-600 text-white",
}

const names: Record<Result, string> = { G: "Ganado", E: "Empatado", P: "Perdido" }

/** Racha de los últimos partidos (más reciente a la derecha). */
export function FormChips({ form, className }: { form: Result[]; className?: string }) {
  return (
    <ol className={cn("flex gap-1", className)} aria-label="Últimos resultados">
      {form.map((r, i) => (
        <li
          key={i}
          title={names[r]}
          className={cn(
            "font-display flex size-6 items-center justify-center rounded-[5px] text-sm font-bold",
            styles[r],
          )}
        >
          {r}
        </li>
      ))}
    </ol>
  )
}
