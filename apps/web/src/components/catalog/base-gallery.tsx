"use client"

import { BellIcon, CalendarPlusIcon, InfoIcon, SettingsIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Crest } from "@/components/sport/brand/crest"

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-muted-foreground">{title}</h4>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}

const surfaces = [
  { label: "Pasto sintético", value: "sintetico" },
  { label: "Cemento", value: "cemento" },
  { label: "Pasto natural", value: "natural" },
]

export function ButtonsGallery() {
  return (
    <div className="space-y-6">
      <Group title="Variantes">
        <Button>Crear liga</Button>
        <Button variant="secondary">Secundario</Button>
        <Button variant="outline">Ver tabla</Button>
        <Button variant="ghost">Cancelar</Button>
        <Button variant="destructive">
          <Trash2Icon /> Eliminar equipo
        </Button>
        <Button variant="link">Ver reglamento</Button>
      </Group>
      <Group title="Tamaños">
        <Button size="xs">Extra chico</Button>
        <Button size="sm">Chico</Button>
        <Button>Normal</Button>
        <Button size="lg">Grande</Button>
        <Button size="icon" aria-label="Configuración">
          <SettingsIcon />
        </Button>
        <Button disabled>Deshabilitado</Button>
      </Group>
      <Group title="Insignias">
        <Badge>Liguilla</Badge>
        <Badge variant="secondary">Jornada 10</Badge>
        <Badge variant="outline">7v7</Badge>
        <Badge variant="destructive">Descenso</Badge>
      </Group>
    </div>
  )
}

export function FormsGallery() {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="g-name">Nombre del equipo</Label>
        <Input id="g-name" placeholder="Tigres FC" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="g-err">Correo del DT</Label>
        <Input id="g-err" aria-invalid defaultValue="jorge@" />
        <p className="text-xs text-destructive">Escribe un correo completo, por ejemplo jorge@correo.com.</p>
      </div>
      <div className="space-y-1.5">
        <Label>Superficie</Label>
        <Select items={surfaces} defaultValue="sintetico">
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {surfaces.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="g-notes">Observaciones</Label>
        <Textarea id="g-notes" placeholder="Incidencias del partido" />
      </div>
      <div className="space-y-3">
        <Label>Formato</Label>
        <RadioGroup defaultValue="una">
          <div className="flex items-center gap-2">
            <RadioGroupItem value="una" id="r-una" />
            <Label htmlFor="r-una" className="font-normal">Una vuelta</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="ida" id="r-ida" />
            <Label htmlFor="r-ida" className="font-normal">Ida y vuelta</Label>
          </div>
        </RadioGroup>
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Checkbox id="c-tercer" defaultChecked />
          <Label htmlFor="c-tercer" className="font-normal">Jugar partido por tercer lugar</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="c-pen" />
          <Label htmlFor="c-pen" className="font-normal">Punto extra por penales en empate</Label>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="s-pub" className="font-normal">Tabla pública</Label>
          <Switch id="s-pub" defaultChecked />
        </div>
      </div>
      <div className="space-y-3">
        <Label>Duración de cada tiempo: 25 minutos</Label>
        <Slider defaultValue={[25]} min={10} max={45} step={5} />
      </div>
      <div className="space-y-3">
        <Label>Días de juego</Label>
        <ToggleGroup defaultValue={["S"]} multiple variant="outline">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
            <ToggleGroupItem key={d} value={d} aria-label={d}>
              {d}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}

export function FeedbackGallery() {
  return (
    <div className="space-y-5">
      <Alert>
        <InfoIcon />
        <AlertTitle>Inscripciones abiertas</AlertTitle>
        <AlertDescription>Quedan 4 lugares para el Clausura 2027.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <TriangleAlertIcon />
        <AlertTitle>Faltan horarios</AlertTitle>
        <AlertDescription>La jornada necesita 8 horarios y solo hay 6. Agrega una cancha o un día.</AlertDescription>
      </Alert>
      <div className="space-y-1.5">
        <p className="text-sm">Temporada: jornada 9 de 15</p>
        <Progress value={60} />
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => toast.success("Resultado guardado")}>Aviso de éxito</Button>
        <Button variant="outline" size="sm" onClick={() => toast.warning("Jugador suspendido: no puede alinear")}>Advertencia</Button>
        <Button variant="outline" size="sm" onClick={() => toast.error("No se pudo guardar. Revisa tu conexión e intenta de nuevo.")}>Error</Button>
        <Button variant="outline" size="sm" onClick={() => toast.info("Sin señal: el resultado se enviará al reconectar")}>Modo sin conexión</Button>
      </div>
    </div>
  )
}

export function OverlaysGallery() {
  return (
    <div className="flex flex-wrap gap-3">
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          <Trash2Icon /> Eliminar partido
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar Tigres FC vs Leones?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borran el resultado, los goles y las tarjetas de este partido. La tabla se recalcula. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Conservar partido</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => toast.success("Partido eliminado")}>
              Eliminar partido
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet>
        <SheetTrigger render={<Button variant="outline" />}>
          <CalendarPlusIcon /> Reprogramar (panel lateral)
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Reprogramar partido</SheetTitle>
            <SheetDescription>Elige la nueva fecha, hora y cancha. Los equipos reciben un aviso.</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 px-4">
            <Input type="date" defaultValue="2026-11-21" />
            <Input type="time" defaultValue="19:00" />
            <Button className="w-full" onClick={() => toast.success("Partido reprogramado")}>Reprogramar partido</Button>
          </div>
        </SheetContent>
      </Sheet>

      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>Criterios de desempate</PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>Orden de desempate</PopoverTitle>
            <PopoverDescription>
              1. Puntos. 2. Diferencia de goles. 3. Goles a favor. 4. Enfrentamiento directo. 5. Fair play.
            </PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>

      <Tooltip>
        <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Notificaciones" />}>
          <BellIcon />
        </TooltipTrigger>
        <TooltipContent>2 avisos sin leer</TooltipContent>
      </Tooltip>

      <HoverCard>
        <HoverCardTrigger render={<a href="#" className="self-center text-sm font-semibold underline underline-offset-4" />}>
          Tigres FC
        </HoverCardTrigger>
        <HoverCardContent>
          <div className="flex gap-3">
            <Crest initials="TIG" primary="#ea580c" secondary="#111827" className="size-10" />
            <div>
              <p className="font-semibold">Tigres FC</p>
              <p className="text-xs text-muted-foreground">1° lugar, 22 puntos. DT Jorge Medina.</p>
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>

      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>Acciones del partido</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Ver cédula</DropdownMenuItem>
          <DropdownMenuItem>Asignar árbitro</DropdownMenuItem>
          <DropdownMenuItem>Reprogramar</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">Marcar como no presentado</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function NavigationGallery() {
  return (
    <div className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#">Ligas</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="#">Liga Sabatina 7v7</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Tigres FC</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Tabs defaultValue="plantel">
        <TabsList variant="line">
          <TabsTrigger value="plantel">Plantel</TabsTrigger>
          <TabsTrigger value="partidos">Partidos</TabsTrigger>
          <TabsTrigger value="estadisticas">Estadísticas</TabsTrigger>
        </TabsList>
        <TabsContent value="plantel" className="pt-2 text-sm text-muted-foreground">14 jugadores inscritos.</TabsContent>
        <TabsContent value="partidos" className="pt-2 text-sm text-muted-foreground">9 jugados, 6 por jugar.</TabsContent>
        <TabsContent value="estadisticas" className="pt-2 text-sm text-muted-foreground">24 goles a favor, 9 en contra.</TabsContent>
      </Tabs>

      <Accordion defaultValue={["reglas"]} className="rounded-xl ring-1 ring-foreground/10">
        <AccordionItem value="reglas" className="px-4">
          <AccordionTrigger>Reglas de partido</AccordionTrigger>
          <AccordionContent>Dos tiempos de 25 minutos, cambios ilimitados con reingreso, mínimo 5 jugadores para iniciar.</AccordionContent>
        </AccordionItem>
        <AccordionItem value="disciplina" className="px-4">
          <AccordionTrigger>Disciplina</AccordionTrigger>
          <AccordionContent>5 amarillas acumuladas suspenden un partido. Roja directa: mínimo 1 partido.</AccordionContent>
        </AccordionItem>
      </Accordion>

      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#" text="Anterior" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#" isActive>
              2
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#">3</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#" text="Siguiente" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>

      <div className="flex items-center gap-2">
        {["JM", "AT", "RC", "PS"].map((i) => (
          <Avatar key={i}>
            <AvatarFallback>{i}</AvatarFallback>
          </Avatar>
        ))}
        <span className="text-sm text-muted-foreground">4 directores técnicos</span>
      </div>
    </div>
  )
}
