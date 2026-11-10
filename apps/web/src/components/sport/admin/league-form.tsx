"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

const modalidades = [
  { label: "Fútbol 5 (5v5)", value: "5v5" },
  { label: "Fútbol 6 (6v6)", value: "6v6" },
  { label: "Fútbol 7 (7v7)", value: "7v7" },
  { label: "Fútbol 9 (9v9)", value: "9v9" },
  { label: "Fútbol 11 (11v11)", value: "11v11" },
]

const formatos = [
  { label: "Una vuelta (todos contra todos)", value: "una-vuelta" },
  { label: "Ida y vuelta", value: "ida-vuelta" },
]

const descensos = [
  { label: "Sin descenso", value: "0" },
  { label: "1 equipo", value: "1" },
  { label: "2 equipos", value: "2" },
  { label: "3 equipos", value: "3" },
]

const dias = ["L", "M", "X", "J", "V", "S", "D"]

/** Prototipo del formulario de creación de liga. */
export function LeagueForm() {
  const [liguilla, setLiguilla] = useState(true)
  const [diasSel, setDiasSel] = useState<string[]>(["S"])

  const toggleDia = (d: string) =>
    setDiasSel((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva liga</CardTitle>
        <CardDescription>Configuración básica de la temporada</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="nombre">Nombre</Label>
          <Input id="nombre" placeholder="Liga Sabatina 7v7" />
        </div>

        <div className="grid gap-2">
          <Label>Modalidad</Label>
          <Select items={modalidades} defaultValue="7v7">
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modalidades.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="cupos">Cupos</Label>
          <Input id="cupos" type="number" min={2} defaultValue={16} />
        </div>

        <div className="grid gap-2">
          <Label>Formato</Label>
          <Select items={formatos} defaultValue="una-vuelta">
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {formatos.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label>Descenso</Label>
          <Select items={descensos} defaultValue="2">
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {descensos.map((d) => (
                <SelectItem key={d.value} value={d.value}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label>Días de juego</Label>
          <div className="flex flex-wrap gap-2">
            {dias.map((d) => (
              <Button
                key={d}
                type="button"
                size="icon-lg"
                variant={diasSel.includes(d) ? "default" : "outline"}
                aria-pressed={diasSel.includes(d)}
                onClick={() => toggleDia(d)}
              >
                {d}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
          <div>
            <Label htmlFor="liguilla">Liguilla</Label>
            <p className="text-xs text-muted-foreground">
              {liguilla ? "Clasifican los 8 primeros" : "Campeón = 1er lugar de la tabla"}
            </p>
          </div>
          <Switch id="liguilla" checked={liguilla} onCheckedChange={setLiguilla} />
        </div>
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Vista previa</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Capacidad del calendario</DialogTitle>
              <DialogDescription>
                16 equipos → 8 partidos por jornada. Con 2 canchas y 4 horarios por día hay 8
                slots: la jornada cabe en 1 día ({diasSel.join(", ") || "sin días"}).
              </DialogDescription>
            </DialogHeader>
            <DialogFooter showCloseButton />
          </DialogContent>
        </Dialog>
        <Button onClick={() => toast.success("Liga creada (demo)")}>Crear liga</Button>
      </CardFooter>
    </Card>
  )
}
