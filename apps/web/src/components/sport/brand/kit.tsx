import { useId } from "react"
import { cn } from "@/lib/utils"

type KitPattern = "liso" | "franjas" | "banda" | "mitades"

type KitProps = {
  primary: string
  secondary: string
  pattern?: KitPattern
  number?: number
  name?: string
  /** Color del número y nombre. Por defecto: secundario en uniforme liso, blanco en los demás */
  numberColor?: string
  className?: string
}

/** Uniforme (jersey) dibujado con los colores del equipo. Útil para elegir local/visita. */
export function Kit({ primary, secondary, pattern = "liso", number, name, numberColor, className }: KitProps) {
  const id = useId()
  const ink = numberColor ?? (pattern === "liso" ? secondary : "#ffffff")
  const shirt =
    "M60 8 L84 4 C88 14 112 14 116 4 L140 8 L176 30 L162 64 L144 56 L144 192 L56 192 L56 56 L38 64 L24 30 Z"

  return (
    <svg viewBox="0 0 200 200" className={cn("size-28", className)} role="img" aria-label="Uniforme">
      <defs>
        <clipPath id={`${id}-shirt`}>
          <path d={shirt} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-shirt)`}>
        <rect width="200" height="200" fill={primary} />
        {pattern === "franjas" &&
          [64, 96, 128].map((x) => <rect key={x} x={x} y="0" width="14" height="200" fill={secondary} />)}
        {pattern === "banda" && <path d="M40 30 L70 0 L180 150 L150 180 Z" fill={secondary} />}
        {pattern === "mitades" && <rect x="100" y="0" width="100" height="200" fill={secondary} />}
        {/* cuello y puños */}
        <path d="M84 4 C88 14 112 14 116 4" fill="none" stroke={secondary} strokeWidth="6" />
        <path d="M24 30 L38 64" stroke={secondary} strokeWidth="8" />
        <path d="M176 30 L162 64" stroke={secondary} strokeWidth="8" />
      </g>
      <path d={shirt} fill="none" stroke="rgb(0 0 0 / 0.25)" strokeWidth="2.5" strokeLinejoin="round" />
      {name && (
        <text x="100" y="80" textAnchor="middle" className="font-display" fontSize="16" fontWeight="800" fill={ink} stroke="rgb(0 0 0 / 0.45)" strokeWidth="2" paintOrder="stroke" letterSpacing="1">
          {name}
        </text>
      )}
      {number !== undefined && (
        <text
          x="100"
          y={name ? 150 : 135}
          textAnchor="middle"
          className="font-display"
          fontSize="64"
          fontWeight="900"
          fill={ink}
          stroke="rgb(0 0 0 / 0.55)"
          strokeWidth="4"
          paintOrder="stroke"
        >
          {number}
        </text>
      )}
    </svg>
  )
}
