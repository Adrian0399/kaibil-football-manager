import { useId } from "react"
import { cn } from "@/lib/utils"

type CrestProps = {
  initials: string
  primary: string
  secondary: string
  className?: string
  title?: string
}

/** Escudo genérico con los colores del equipo. Se usa mientras el equipo no suba su escudo. */
export function Crest({ initials, primary, secondary, className, title }: CrestProps) {
  const id = useId()
  const shield = "M50 3 L95 17 V57 C95 88 73 106 50 117 C27 106 5 88 5 57 V17 Z"

  return (
    <svg
      viewBox="0 0 100 120"
      className={cn("size-12 shrink-0 drop-shadow-sm", className)}
      role="img"
      aria-label={title ?? `Escudo ${initials}`}
    >
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={shield} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="100" height="120" fill={primary} />
        <path d="M-10 92 L110 28 V52 L-10 116 Z" fill={secondary} opacity="0.9" />
      </g>
      <path d={shield} fill="none" stroke="rgb(0 0 0 / 0.25)" strokeWidth="3" />
      <path d="M50 10 L88 22 V57 C88 84 69 100 50 110" fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="2" />
      <text
        x="50"
        y="66"
        textAnchor="middle"
        dominantBaseline="middle"
        className="font-display"
        fontSize="34"
        fontWeight="800"
        fill="#fff"
        stroke="rgb(0 0 0 / 0.35)"
        strokeWidth="1.2"
        paintOrder="stroke"
      >
        {initials}
      </text>
    </svg>
  )
}
