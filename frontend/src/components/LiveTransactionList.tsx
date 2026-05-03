import { Link } from 'react-router-dom'
import { useRealtime } from '../contexts/RealtimeContext'
import { StatusBadge } from './StatusBadge'

export function LiveTransactionList() {
  const { transactions } = useRealtime()

  return (
    <div
      style={{
        flex: 1,
        background: 'var(--card)',
        border: '1px solid var(--card-border)',
        borderRadius: 8,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: 'var(--accent)',
              animation: 'blink 1.8s ease-in-out infinite',
            }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
            Canlı İşlemler
          </span>
        </div>
        <span
          style={{
            fontSize: 11,
            color: 'var(--text-muted)',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {transactions.length} kayıt
        </span>
      </div>

      {/* Table */}
      <div style={{ overflow: 'auto', flex: 1 }}>
        {transactions.length === 0 ? (
          <div
            style={{
              padding: 32,
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 13,
            }}
          >
            İşlem bekleniyor...
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--divider)' }}>
                {['TX ID', 'KULLANICI', 'TUTAR', 'KONUM', 'SAAT', 'DURUM'].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: '7px 14px',
                      textAlign: 'left',
                      fontSize: 10,
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      letterSpacing: '0.07em',
                      fontFamily: "'JetBrains Mono', monospace",
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr
                  key={tx.id}
                  style={{
                    borderBottom: '1px solid var(--divider)',
                    cursor: 'pointer',
                    background:
                      tx.status === 'suspicious' ? 'var(--fraud-soft)' : 'transparent',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = 'var(--row-hover)')
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background =
                      tx.status === 'suspicious' ? 'var(--fraud-soft)' : 'transparent')
                  }
                >
                  <td
                    style={{
                      padding: '9px 14px',
                      fontFamily: "'JetBrains Mono', monospace",
                      color: 'var(--accent)',
                      fontSize: 11,
                    }}
                  >
                    #{tx.id}
                  </td>
                  <td
                    style={{
                      padding: '9px 14px',
                      fontFamily: "'JetBrains Mono', monospace",
                      color: 'var(--text)',
                    }}
                  >
                    <Link
                      to={`/users/${tx.user_id}`}
                      style={{
                        color: 'inherit',
                        textDecoration: 'none',
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.textDecoration = 'underline')
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.textDecoration = 'none')
                      }
                    >
                      {tx.user_id}
                    </Link>
                  </td>
                  <td
                    style={{
                      padding: '9px 14px',
                      fontFamily: "'JetBrains Mono', monospace",
                      color: 'var(--text)',
                      fontWeight: 500,
                    }}
                  >
                    ₺{tx.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ padding: '9px 14px', color: 'var(--text-sub)' }}>
                    {tx.location}
                  </td>
                  <td
                    style={{
                      padding: '9px 14px',
                      fontFamily: "'JetBrains Mono', monospace",
                      color: 'var(--text-muted)',
                      fontSize: 11,
                    }}
                  >
                    {new Date(tx.created_at).toLocaleTimeString('tr')}
                  </td>
                  <td style={{ padding: '9px 14px' }}>
                    <StatusBadge status={tx.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
