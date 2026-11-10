"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

export const brands = [
  { id: "rojo", label: "Rojo", swatch: "#d7182a" },
  { id: "verde", label: "Verde", swatch: "#0c8a3e" },
  { id: "azul", label: "Azul", swatch: "#1d4ed8" },
  { id: "gris", label: "Gris", swatch: "#4b5563" },
  { id: "amarillo", label: "Amarillo", swatch: "#f5c400" },
] as const

export type BrandId = (typeof brands)[number]["id"]

const STORAGE_KEY = "kaibil-brand-demo"

/**
 * Selector de tema solo para el laboratorio de UI.
 * En producción el tema sale de la configuración de la instancia (NEXT_PUBLIC_BRAND).
 */
export function BrandSwitcher() {
  const [current, setCurrent] = useState<string | null>(null)

  // Al montar: ?brand= en la URL, luego el tema guardado, luego el de la instancia
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("brand")
    const valid = brands.some((b) => b.id === fromUrl) ? fromUrl : null
    let saved: string | null = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lee la URL, el DOM y localStorage al montar
    setCurrent(valid ?? saved ?? document.documentElement.getAttribute("data-brand") ?? "rojo")
  }, [])

  // Aplica el tema al <html>
  useEffect(() => {
    if (!current) return
    document.documentElement.setAttribute("data-brand", current)
    try {
      localStorage.setItem(STORAGE_KEY, current)
    } catch {}
  }, [current])

  const apply = (id: BrandId) => setCurrent(id)

  return (
    <div role="radiogroup" aria-label="Color de la liga" className="flex items-center gap-1.5">
      {brands.map((b) => (
        <button
          key={b.id}
          type="button"
          role="radio"
          aria-checked={current === b.id}
          aria-label={b.label}
          title={b.label}
          onClick={() => apply(b.id)}
          className={cn(
            "size-7 rounded-full border-2 border-background ring-1 ring-foreground/15 transition-transform outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
            current === b.id && "scale-110 ring-2 ring-foreground",
          )}
          style={{ backgroundColor: b.swatch }}
        />
      ))}
    </div>
  )
}
