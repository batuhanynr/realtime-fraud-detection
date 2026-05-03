import { useNavigate } from 'react-router-dom'
import { useRealtime } from '../contexts/RealtimeContext'
import { Icon } from '../components/Icons'

export function AlertsPage() {
  const { alerts } = useRealtime()
  const navigate = useNavigate()

  function buildReason(a: (typeof alerts)[0]): string {
    const parts: string[] = []
    if (a.violations.velocity) parts.push('Velocity')
    if (a.violations.amount) parts.push('Amount')
    if (a.violations.location) parts.push('Location')
    return parts.join(' + ') + ' ihlali'
  }

  function getSeverity(a: (typeof alerts)[0]): 'high' | 'medium' {
    const count =
      (a.violations.velocity ? 1 : 0) +
      (a.violations.amount ? 1 : 0) +
      (a.violations.location ? 1 : 0)
    return count >= 3 ? 'high' : 'medium'
  }

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        overflow: 'auto',
        padding: '18px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Full alert table */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--card-border)',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--divider)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Icon name="alerts" size={13} color="var(--fraud)" />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
            Tüm Fraud Alertleri
          </span>
          <span
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              fontFamily: "'JetBrains Mono', monospace",
              marginLeft: 'auto',
            }}
          >
            {alerts.length} olay
          </span>
        </div>

        {alerts.length === 0 ? (
          <div
            style={{
              padding: 32,
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 13,
            }}
          >
            Henüz fraud alert tespit edilmedi.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--divider)' }}>
                {['ALERT ID', 'KULLANICI', 'İHLAL DETAYI', 'TX ID', 'SAAT', 'RİSK'].map(
                  (h) => (
                    <th
                      key={h}
                      style={{
                        padding: '8px 16px',
                        textAlign: 'left',
                        fontSize: 10,
                        fontWeight: 600,
                        color: 'var(--text-muted)',
                        letterSpacing: '0.07em',
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => {
                const severity = getSeverity(a)
                const badgeCfg = {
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
                const badge = badgeCfg[severity]

                return (
                  <tr
                    key={a.fraud_event_id}
                    onClick={() => navigate(`/users/${a.user_id}`)}
                    style={{
                      borderBottom: '1px solid var(--divider)',
                      cursor: 'pointer',
                      transition: 'background 0.1s',
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = 'var(--row-hover)')
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = 'transparent')
                    }
                  >
                    <td
                      style={{
                        padding: '10px 16px',
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--fraud)',
                        fontSize: 11,
                      }}
                    >
                      AL-{a.fraud_event_id}
                    </td>
                    <td
                      style={{
                        padding: '10px 16px',
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--text)',
                        fontWeight: 600,
                      }}
                    >
                      {a.user_id}
                    </td>
                    <td style={{ padding: '10px 16px', color: 'var(--text-sub)' }}>
                      {buildReason(a)}
                    </td>
                    <td
                      style={{
                        padding: '10px 16px',
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--accent)',
                        fontSize: 11,
                      }}
                    >
                      #{a.transaction_id}
                    </td>
                    <td
                      style={{
                        padding: '10px 16px',
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--text-muted)',
                        fontSize: 11,
                      }}
                    >
                      {new Date(a.detected_at).toLocaleTimeString('tr')}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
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
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
