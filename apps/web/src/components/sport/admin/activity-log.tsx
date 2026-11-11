/** Bitácora de auditoría: quién cambió qué y cuándo. */
export function ActivityLog({ items }: { items: { who: string; action: string; detail: string; when: string }[] }) {
  return (
    <ol className="relative space-y-4 border-l-2 border-muted pl-5">
      {items.map((i, idx) => (
        <li key={idx} className="relative">
          <span className="absolute top-1.5 -left-[27px] size-3 rounded-full bg-brand ring-4 ring-background" />
          <p className="text-sm">
            <strong className="font-semibold">{i.who}</strong> {i.action}
          </p>
          <p className="text-xs text-muted-foreground">
            {[i.detail, i.when].filter(Boolean).join(" · ")}
          </p>
        </li>
      ))}
    </ol>
  )
}
