import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Icon } from './Icons'

interface FraudEventResponse {
  id: number
  transaction_id: number
  user_id: string
  velocity_violation: boolean
  amount_violation: boolean
  location_violation: boolean
  detected_at: string
}

export function AlertPanel() {
  const [alerts, setAlerts] = useState<FraudEventResponse[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false

    async function fetchAlerts() {
      try {
        const res = await api.get<FraudEventResponse[]>('/frauds', { params: { limit: 5 } })
        if (!cancelled) setAlerts(res.data)
      } catch {
        // keep stale
      }
    }

    fetchAlerts()
    const id = setInterval(fetchAlerts, 5000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

  function buildReason(a: FraudEventResponse): string {
    const parts: string[] = []
    if (a.velocity_violation) parts.push('Velocity')
    if (a.amount_violation) parts.push('Amount')
    if (a.location_violation) parts.push('Location')
    return parts.join(' + ') + ' ihlali'
  }

  function getSeverity(a: FraudEventResponse): 'high' | 'medium' {
    const count =
      (a.velocity_violation ? 1 : 0) +
      (a.amount_violation ? 1 : 0) +
      (a.location_violation ? 1 : 0)
    return count >= 3 ? 'high' : 'medium'
  }

  function getRiskScore(a: FraudEventResponse): number {
    const count =
      (a.velocity_violation ? 1 : 0) +
      (a.amount_violation ? 1 : 0) +
      (a.location_violation ? 1 : 0)
    return Math.min(95, 40 + count * 20 + Math.floor(Math.random() * 10))
  }

  return (
    <div
      className="alert-panel"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--card-border)',
        borderRadius: 8,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--divider)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Icon name="alerts" size={13} color="var(--fraud)" />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
            Fraud Alerts
          </span>
        </div>
        <span
          style={{
            fontSize: 10,
            color: 'var(--text-muted)',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {alerts.length >= 5 ? '5+' : alerts.length} son
        </span>
      </div>

      {/* Alert cards */}
      <div
        style={{
          overflow: 'auto',
          flex: 1,
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        {alerts.length === 0 ? (
          <div
            style={{
              padding: 24,
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 12,
            }}
          >
            Henüz alert yok.
          </div>
        ) : (
          alerts.map((a) => {
            const severity = getSeverity(a)
            const score = getRiskScore(a)
            const severityBadge = {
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
            }
            const badge = severityBadge[severity]

            return (
              <div
                key={a.id}
                onClick={() => navigate(`/users/${a.user_id}`)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--card-border)',
                  cursor: 'pointer',
                  background: 'transparent',
                  transition: 'all 0.12s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--row-hover)'
                  e.currentTarget.style.borderColor = 'oklch(60% 0.18 22 / 0.3)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                  e.currentTarget.style.borderColor = 'var(--card-border)'
                }}
              >
                {/* Top row: user + severity badge */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: 5,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 12,
                      color: 'var(--text)',
                      fontWeight: 600,
                    }}
                  >
                    {a.user_id}
                  </span>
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
                      background: badge.bg,
                      color: badge.color,
                      border: `1px solid ${badge.border}`,
                    }}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Reason */}
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--text-sub)',
                    marginBottom: 7,
                    lineHeight: 1.4,
                  }}
                >
                  {buildReason(a)}
                </div>

                {/* Score bar + time */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div
                      style={{
                        width: 56,
                        height: 3,
                        borderRadius: 2,
                        background: 'var(--divider)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${score}%`,
                          background: score >= 70 ? 'var(--fraud)' : 'var(--warn)',
                          borderRadius: 2,
                        }}
                      />
                    </div>
                    <span
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 11,
                        fontWeight: 600,
                        color: score >= 70 ? 'var(--fraud)' : 'var(--warn)',
                      }}
                    >
                      {score}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      color: 'var(--text-muted)',
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                  >
                    {new Date(a.detected_at).toLocaleTimeString('tr')}
                  </span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
