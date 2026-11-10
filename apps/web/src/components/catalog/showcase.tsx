import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Ficha de un componente en el catálogo: nombre, para qué sirve, archivo y demo en vivo. */
export function Showcase({
  id,
  title,
  description,
  file,
  children,
  className,
}: {
  id: string
  title: string
  description: string
  file: string
  children: ReactNode
  className?: string
}) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-display text-2xl leading-none font-extrabold">{title}</h3>
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{file}</code>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      <div
        className={cn(
          "rounded-2xl bg-muted/35 p-4 ring-1 ring-foreground/5 sm:p-6",
          "[background-image:radial-gradient(color-mix(in_oklch,var(--foreground)_9%,transparent)_1px,transparent_1px)] [background-size:16px_16px]",
          className,
        )}
      >
        {children}
      </div>
    </section>
  )
}

/** Encabezado de una categoría del catálogo. */
export function CatalogSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-10">
      <header className="space-y-1 border-b-4 border-brand pb-3">
        <h2 className="font-display text-5xl leading-none font-black">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </header>
      {children}
    </section>
  )
}
