import { notFound } from "next/navigation"
import type { ReactNode } from "react"

/** Herramienta interna de diseño (componentes con datos de ejemplo): no existe en producción. */
export default function InternalLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound()
  return children
}
