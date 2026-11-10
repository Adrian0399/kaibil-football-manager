import Link from "next/link"
import { cn } from "@/lib/utils"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type Result = "G" | "E" | "P"

export type StandingRow = {
  team: string
  pj: number
  pg: number
  pe: number
  pp: number
  gf: number
  gc: number
  form: Result[]
  /** Puntos ya calculados (respeta la configuración de la liga). Si falta: 3/1/0 */
  pts?: number
  /** Enlace a la página del equipo */
  href?: string
}

const formColor: Record<Result, string> = {
  G: "bg-emerald-600 text-white",
  E: "bg-muted-foreground/40 text-foreground",
  P: "bg-red-600 text-white",
}

export function StandingsTable({
  rows,
  qualify,
  relegate,
}: {
  rows: StandingRow[]
  qualify: number
  relegate: number
}) {
  const sorted = rows
    .map((r) => ({ ...r, pts: r.pts ?? r.pg * 3 + r.pe, dg: r.gf - r.gc }))
    // Si los puntos vienen calculados, la tabla ya viene ordenada con los desempates de la liga
    .sort((a, b) => (rows.some((x) => x.pts !== undefined) ? 0 : b.pts - a.pts || b.dg - a.dg || b.gf - a.gf))

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 text-center">#</TableHead>
              <TableHead>Equipo</TableHead>
              <TableHead className="text-center">PJ</TableHead>
              <TableHead className="hidden text-center sm:table-cell">PG</TableHead>
              <TableHead className="hidden text-center sm:table-cell">PE</TableHead>
              <TableHead className="hidden text-center sm:table-cell">PP</TableHead>
              <TableHead className="hidden text-center md:table-cell">GF</TableHead>
              <TableHead className="hidden text-center md:table-cell">GC</TableHead>
              <TableHead className="text-center">DG</TableHead>
              <TableHead className="text-center font-bold">Pts</TableHead>
              <TableHead className="hidden lg:table-cell">Forma</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((r, i) => {
              const pos = i + 1
              const inQualify = pos <= qualify
              const inRelegation = pos > sorted.length - relegate
              return (
                <TableRow key={r.team}>
                  <TableCell
                    className={cn(
                      "border-l-4 border-transparent text-center font-medium tabular-nums",
                      inQualify && "border-emerald-600",
                      inRelegation && "border-red-600",
                    )}
                  >
                    {pos}
                  </TableCell>
                  <TableCell className="font-medium">
                    {r.href ? (
                      <Link href={r.href} className="hover:text-brand hover:underline">
                        {r.team}
                      </Link>
                    ) : (
                      r.team
                    )}
                  </TableCell>
                  <TableCell className="text-center tabular-nums">{r.pj}</TableCell>
                  <TableCell className="hidden text-center tabular-nums sm:table-cell">{r.pg}</TableCell>
                  <TableCell className="hidden text-center tabular-nums sm:table-cell">{r.pe}</TableCell>
                  <TableCell className="hidden text-center tabular-nums sm:table-cell">{r.pp}</TableCell>
                  <TableCell className="hidden text-center tabular-nums md:table-cell">{r.gf}</TableCell>
                  <TableCell className="hidden text-center tabular-nums md:table-cell">{r.gc}</TableCell>
                  <TableCell className="text-center tabular-nums">
                    {r.dg > 0 ? `+${r.dg}` : r.dg}
                  </TableCell>
                  <TableCell className="text-center font-bold tabular-nums">{r.pts}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex gap-1">
                      {r.form.map((f, j) => (
                        <span
                          key={j}
                          className={cn(
                            "flex size-5 items-center justify-center rounded text-[10px] font-bold",
                            formColor[f],
                          )}
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-emerald-600" /> Liguilla (1–{qualify})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-red-600" /> Descenso ({relegate})
        </span>
      </div>
    </div>
  )
}
