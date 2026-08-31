import { cn } from '@/lib/utils'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

// Deterministic hue per person so the same user keeps the same colour across
// sessions without storing one.
function hue(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360
  return h
}

export function Avatar({
  name,
  size = 24,
  className,
}: {
  name: string | null | undefined
  size?: number
  className?: string
}) {
  const label = name?.trim() || 'Unassigned'
  const assigned = Boolean(name?.trim())
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium text-white select-none',
        !assigned && 'border border-dashed border-border bg-transparent text-muted-foreground',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        backgroundColor: assigned ? `oklch(0.62 0.14 ${hue(label)})` : undefined,
      }}
    >
      {assigned ? initials(label) : '?'}
    </span>
  )
}
