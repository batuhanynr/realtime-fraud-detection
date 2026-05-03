interface StatusBadgeProps {
  status: 'approved' | 'suspicious' | 'high' | 'medium' | 'low'
}

const config: Record<string, { bg: string; color: string; border: string; label: string }> = {
  suspicious: {
    bg: 'oklch(60% 0.18 22 / 0.12)',
    color: 'oklch(65% 0.16 22)',
    border: 'oklch(60% 0.18 22 / 0.28)',
    label: 'SUSPICIOUS',
  },
  approved: {
    bg: 'oklch(62% 0.15 155 / 0.10)',
    color: 'oklch(62% 0.15 155)',
    border: 'oklch(62% 0.15 155 / 0.22)',
    label: 'OK',
  },
  high: {
    bg: 'oklch(60% 0.18 22 / 0.12)',
    color: 'oklch(65% 0.16 22)',
    border: 'oklch(60% 0.18 22 / 0.28)',
    label: 'HIGH',
  },
  medium: {
    bg: 'oklch(70% 0.15 60 / 0.12)',
    color: 'oklch(70% 0.15 60)',
    border: 'oklch(70% 0.15 60 / 0.28)',
    label: 'MEDIUM',
  },
  low: {
    bg: 'oklch(62% 0.15 155 / 0.10)',
    color: 'oklch(62% 0.15 155)',
    border: 'oklch(62% 0.15 155 / 0.22)',
    label: 'LOW',
  },
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const c = config[status] || config.approved
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 7px',
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: "'JetBrains Mono', monospace",
        letterSpacing: '0.04em',
        background: c.bg,
        color: c.color,
        border: `1px solid ${c.border}`,
      }}
    >
      {c.label}
    </span>
  )
}
