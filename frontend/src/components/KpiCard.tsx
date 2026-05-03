import { useEffect, useState } from 'react'

interface KpiCardProps {
  label: string
  value: string | number
  accent?: string
  pulse?: boolean
  delay?: number
}

export function KpiCard({ label, value, accent, pulse = false, delay = 0 }: KpiCardProps) {
  const [visible, setVisible] = useState(false)
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(t)
  }, [delay])

  const showLine = pulse || hovered

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: 'var(--card)',
        border: '1px solid var(--card-border)',
        borderRadius: 10,
        padding: '18px 20px',
        flex: 1,
        minWidth: 0,
        position: 'relative',
        overflow: 'hidden',
        opacity: visible ? 1 : 0,
        transform: visible ? 'none' : 'translateY(6px)',
        transition: 'opacity 0.35s ease, transform 0.35s ease, border-color 0.2s ease',
        cursor: 'default',
        borderColor: hovered ? (accent || 'var(--accent)') : 'var(--card-border)',
      }}
    >
      {/* Top accent line — appears on hover or when pulse prop is set */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '2px',
          background: accent || 'var(--accent)',
          borderRadius: '10px 10px 0 0',
          opacity: showLine ? 1 : 0,
          transition: 'opacity 0.2s ease',
        }}
      />
      <div
        style={{
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.07em',
          marginBottom: 8,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 26,
          fontWeight: 600,
          fontFamily: "'JetBrains Mono', monospace",
          color: accent || 'var(--text)',
          lineHeight: 1,
        }}
      >
        {value}
      </div>
    </div>
  )
}
