import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'

const TIME_RANGES = [
  { label: '1 min', points: 12, bucketSec: 5 },
  { label: '3 min', points: 18, bucketSec: 10 },
  { label: '10 min', points: 20, bucketSec: 30 },
]

const ACCENT = 'var(--accent)'
const FRAUD = 'var(--fraud)'
const ACCENT_RAW = 'oklch(62% 0.15 265)'
const FRAUD_RAW = 'oklch(60% 0.18 22)'

interface BucketPoint {
  bucket_start: string
  total: number
  suspicious: number
}

interface HoverState {
  i: number
  d: BucketPoint & { time: string }
}

function formatBucketTime(isoStr: string): string {
  return new Date(isoStr).toLocaleTimeString('tr', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function FraudRateChart() {
  const [rangeIdx, setRangeIdx] = useState(1)
  const [rawData, setRawData] = useState<BucketPoint[]>([])
  const [hover, setHover] = useState<HoverState | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerW, setContainerW] = useState(560)

  const range = TIME_RANGES[rangeIdx]

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setContainerW(entry.contentRect.width)
    })
    ro.observe(el)
    setContainerW(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const res = await api.get<BucketPoint[]>('/stats/timeseries', {
          params: { buckets: range.points, bucket_sec: range.bucketSec },
        })
        if (!cancelled) setRawData(res.data)
      } catch {
        // silent — keep stale data visible
      }
    }

    fetchData()
    const id = setInterval(fetchData, 5000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [range.points, range.bucketSec])

  const data = rawData.map((d) => ({ ...d, time: formatBucketTime(d.bucket_start) }))

  const W = containerW
  const H = 140
  const pad = { t: 12, r: 12, b: 30, l: 36 }
  const w = Math.max(1, W - pad.l - pad.r)
  const h = H - pad.t - pad.b
  const maxVal = Math.max(...data.map((d) => d.total), 4)
  const xs = (i: number) => (i / Math.max(1, data.length - 1)) * w
  const ys = (v: number) => h - (v / maxVal) * h

  const totalLine = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(d.total).toFixed(1)}`)
    .join(' ')
  const totalArea = `${totalLine} L${xs(data.length - 1).toFixed(1)},${h} L0,${h} Z`
  const suspLine = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(d.suspicious).toFixed(1)}`)
    .join(' ')
  const suspArea = `${suspLine} L${xs(data.length - 1).toFixed(1)},${h} L0,${h} Z`

  const grid = [0, 0.33, 0.67, 1]
  const labelEvery = containerW < 400 ? Math.ceil(data.length / 3) : Math.ceil(data.length / 6)

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current) return
      const rect = svgRef.current.getBoundingClientRect()
      const mx = e.clientX - rect.left - (pad.l / W) * rect.width
      const chartW = rect.width * (w / W)
      const frac = Math.max(0, Math.min(1, mx / chartW))
      const i = Math.round(frac * (data.length - 1))
      setHover({ i, d: data[i] })
    },
    [data, w, W],
  )

  const handleMouseLeave = useCallback(() => setHover(null), [])

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<SVGSVGElement>) => {
      if (!svgRef.current || e.touches.length === 0) return
      const touch = e.touches[0]
      const rect = svgRef.current.getBoundingClientRect()
      const mx = touch.clientX - rect.left - (pad.l / W) * rect.width
      const chartW = rect.width * (w / W)
      const frac = Math.max(0, Math.min(1, mx / chartW))
      const i = Math.round(frac * (data.length - 1))
      setHover({ i, d: data[i] })
    },
    [data, w, W],
  )

  const handleTouchEnd = useCallback(() => setHover(null), [])

  const hx = hover ? xs(hover.i) : null

  return (
    <div
      style={{
        background: 'var(--card)',
        border: '1px solid var(--card-border)',
        borderRadius: 10,
        padding: '16px 18px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
            Transaction Rate
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 18, height: 2, background: ACCENT }} />
            <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>Total</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 18, borderTop: `2px dashed ${FRAUD}` }} />
            <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>Suspicious</span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 3,
            background: 'var(--input-bg)',
            border: '1px solid var(--input-border)',
            borderRadius: 6,
            padding: 2,
          }}
        >
          {TIME_RANGES.map((r, i) => (
            <button
              key={r.label}
              onClick={() => setRangeIdx(i)}
              style={{
                padding: '4px 12px',
                borderRadius: 5,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "'JetBrains Mono', monospace",
                background: rangeIdx === i ? ACCENT : 'transparent',
                color: rangeIdx === i ? '#fff' : 'var(--text-sub)',
                transition: 'all 0.15s',
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={containerRef} style={{ position: 'relative', width: '100%', height: H }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          style={{ width: '100%', height: '100%', overflow: 'visible', cursor: 'crosshair', display: 'block' }}
          preserveAspectRatio="xMidYMid meet"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <defs>
            <linearGradient id="cg1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT_RAW} stopOpacity="0.22" />
              <stop offset="100%" stopColor={ACCENT_RAW} stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="cg2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={FRAUD_RAW} stopOpacity="0.25" />
              <stop offset="100%" stopColor={FRAUD_RAW} stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <g transform={`translate(${pad.l},${pad.t})`}>
            {grid.map((v, gi) => (
              <g key={gi}>
                <line
                  x1="0"
                  y1={h - v * h}
                  x2={w}
                  y2={h - v * h}
                  stroke="var(--divider)"
                  strokeDasharray="3 4"
                />
                <text
                  x="-8"
                  y={h - v * h + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--text-muted)"
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {Math.round(v * maxVal)}
                </text>
              </g>
            ))}

            {data.length > 1 && (
              <>
                <path d={totalArea} fill="url(#cg1)" />
                <path d={totalLine} fill="none" stroke={ACCENT_RAW} strokeWidth="1.5" />
                <path d={suspArea} fill="url(#cg2)" />
                <path
                  d={suspLine}
                  fill="none"
                  stroke={FRAUD_RAW}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </>
            )}

            {data.map((d, i) =>
              i % labelEvery === 0 ? (
                <text
                  key={i}
                  x={xs(i)}
                  y={h + 18}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--text-muted)"
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {d.time.slice(0, 5)}
                </text>
              ) : null,
            )}

            {hover && hx !== null && (
              <>
                <line
                  x1={hx}
                  y1={0}
                  x2={hx}
                  y2={h}
                  stroke="var(--text-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={hx}
                  cy={ys(hover.d.total)}
                  r="5"
                  fill={ACCENT_RAW}
                  stroke="var(--card)"
                  strokeWidth="2"
                />
                <circle
                  cx={hx}
                  cy={ys(hover.d.suspicious)}
                  r="5"
                  fill={FRAUD_RAW}
                  stroke="var(--card)"
                  strokeWidth="2"
                />
              </>
            )}
          </g>
        </svg>

        {hover &&
          (() => {
            const svgEl = svgRef.current
            if (!svgEl) return null
            const rect = svgEl.getBoundingClientRect()
            const chartW = rect.width * (w / W)
            const chartX = (pad.l / W) * rect.width
            const px = chartX + (hover.i / (data.length - 1)) * chartW
            const left = px > rect.width * 0.65 ? px - 140 : px + 14

            return (
              <div
                style={{
                  position: 'absolute',
                  top: 6,
                  left,
                  pointerEvents: 'none',
                  background: 'var(--card)',
                  border: '1px solid var(--card-border)',
                  borderRadius: 8,
                  padding: '9px 13px',
                  minWidth: 128,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
                  zIndex: 10,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--text-muted)',
                    fontFamily: "'JetBrains Mono', monospace",
                    marginBottom: 6,
                  }}
                >
                  {hover.d.time}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>Total</span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                        color: ACCENT,
                      }}
                    >
                      {hover.d.total}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-sub)' }}>Suspicious</span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        fontFamily: "'JetBrains Mono', monospace",
                        color: FRAUD,
                      }}
                    >
                      {hover.d.suspicious}
                    </span>
                  </div>
                </div>
              </div>
            )
          })()}
      </div>
    </div>
  )
}
