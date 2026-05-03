interface RiskGaugeProps {
  score: number
}

export function RiskGauge({ score }: RiskGaugeProps) {
  const r = 40
  const cx = 52
  const cy = 52
  const circ = 2 * Math.PI * r
  const arc = circ * 0.75
  const off = circ * 0.125
  const filled = (score / 100) * arc
  const color =
    score >= 70
      ? 'var(--fraud)'
      : score >= 40
      ? 'var(--warn)'
      : 'var(--safe)'

  return (
    <div style={{ position: 'relative', width: 104, height: 104 }}>
      <svg
        viewBox="0 0 104 104"
        style={{ width: '100%', height: '100%', transform: 'rotate(-225deg)' }}
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--divider)"
          strokeWidth="7"
          strokeDasharray={`${arc} ${circ - arc}`}
          strokeDashoffset={-off}
          strokeLinecap="round"
        />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeDasharray={`${filled} ${circ - filled}`}
          strokeDashoffset={-off}
          strokeLinecap="round"
          style={{ transition: 'all 0.7s ease' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 20,
            fontWeight: 600,
            color,
            lineHeight: 1,
          }}
        >
          {score}
        </span>
        <span
          style={{
            fontSize: 9,
            color: 'var(--text-muted)',
            letterSpacing: '0.07em',
            marginTop: 2,
            textTransform: 'uppercase',
          }}
        >
          risk
        </span>
      </div>
    </div>
  )
}
