import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

type Payment = { concept: string; amount: number; status: "pagado" | "pendiente" | "vencido"; date: string }

const statusStyles = {
  pagado: "text-emerald-700 dark:text-emerald-400",
  pendiente: "text-amber-700 dark:text-amber-400",
  vencido: "text-red-700 dark:text-red-400",
}
const statusLabels = { pagado: "Pagado", pendiente: "Pendiente", vencido: "Vencido" }

const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

/** Estado de cuenta de un equipo: inscripción, arbitrajes y multas. */
export function AccountStatement({ team, items }: { team: string; items: Payment[] }) {
  const owed = items.filter((i) => i.status !== "pagado").reduce((s, i) => s + i.amount, 0)
  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <header className="flex items-end justify-between gap-3 border-b p-4">
        <div>
          <p className="text-sm text-muted-foreground">Estado de cuenta</p>
          <h3 className="font-display text-2xl leading-none font-extrabold">{team}</h3>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Saldo pendiente</p>
          <p className={cn("font-display text-3xl leading-none font-black tabular-nums", owed > 0 && "text-red-700 dark:text-red-400")}>
            {mxn.format(owed)}
          </p>
        </div>
      </header>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.concept} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate">{i.concept}</p>
              <p className="text-xs text-muted-foreground">{i.date}</p>
            </div>
            <div className="text-right">
              <p className="font-medium tabular-nums">{mxn.format(i.amount)}</p>
              <p className={cn("text-xs font-medium", statusStyles[i.status])}>{statusLabels[i.status]}</p>
            </div>
          </li>
        ))}
      </ul>
      {owed > 0 && (
        <footer className="border-t p-4">
          <Button className="w-full">Pagar {mxn.format(owed)}</Button>
        </footer>
      )}
    </section>
  )
}
