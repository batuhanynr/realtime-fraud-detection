import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import type { Transaction } from '../types'
import { fetchUserTransactions } from '../lib/api'
import { KpiCard } from '../components/KpiCard'
import { RiskGauge } from '../components/RiskGauge'
import { StatusBadge } from '../components/StatusBadge'
import { Icon } from '../components/Icons'

export function UserDetail() {
  const { userId } = useParams<{ userId: string }>()
  return userId ? <UserTransactions key={userId} userId={userId} /> : null
}

function UserTransactions({ userId }: { userId: string }) {
  const [txs, setTxs] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let active = true
    fetchUserTransactions(userId)
      .then((transactions) => {
        if (active) setTxs(transactions)
      })
      .catch((e) => {
        if (active) setError(e.message ?? 'Yüklenemedi')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userId])

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 40)
    return () => clearTimeout(t)
  }, [])

  const stats = useMemo(() => {
    const total = txs.length
    const suspicious = txs.filter((t) => t.status === 'suspicious').length
    const ratio = total ? suspicious / total : 0
    const riskScore = Math.min(100, Math.round(ratio * 130))
    const risk: 'low' | 'medium' | 'high' =
      ratio >= 0.5 ? 'high' : ratio >= 0.2 ? 'medium' : 'low'
    const totalAmount = txs.reduce((s, t) => s + t.amount, 0)
    const avg = total ? totalAmount / total : 0
    // Determine most recent location
    const lastLocation = txs.length > 0 ? txs[0].location : '—'
    return { total, suspicious, ratio, risk, riskScore, totalAmount, avg, lastLocation }
  }, [txs])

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
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.25s ease',
      }}
    >
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Link
          to="/users"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            background: 'none',
            border: 'none',
            color: 'var(--accent)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 500,
            textDecoration: 'none',
          }}
        >
          <Icon name="chevronLeft" size={14} color="var(--accent)" />
          Users
        </Link>
        <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>·</span>
        <span
          style={{
            fontSize: 14,
            fontWeight: 700,
            color: 'var(--text)',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {userId}
        </span>
      </div>

      {loading && (
        <div style={{ color: 'var(--text-muted)', padding: 20 }}>Yükleniyor...</div>
      )}
      {error && <div style={{ color: 'var(--fraud)', padding: 20 }}>{error}</div>}

      {!loading && !error && (
        <>
          {/* KPIs + Risk Gauge */}
          <div className="user-detail-top-row" style={{ display: 'flex', gap: 10 }}>
            <div className="kpi-grid" style={{ display: 'grid', gap: 10, flex: 1 }}>
              <KpiCard label="Toplam Tx" value={stats.total} accent="var(--accent)" delay={0} />
              <KpiCard
                label="Şüpheli"
                value={stats.suspicious}
                accent="var(--fraud)"
                pulse={stats.suspicious > 0}
                delay={50}
              />
              <KpiCard
                label="Ort. Tutar"
                value={`₺${stats.avg.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                accent="var(--accent)"
                delay={100}
              />
              <KpiCard
                label="Konum"
                value={stats.lastLocation}
                accent="var(--accent)"
                delay={150}
              />
            </div>

            {/* Risk Gauge card */}
            <div
              className="risk-gauge-card"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--card-border)',
                borderRadius: 8,
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 500,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                }}
              >
                Risk Skoru
              </span>
              <RiskGauge score={stats.riskScore} />
              <StatusBadge status={stats.risk} />
            </div>
          </div>

          {/* Transaction History */}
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
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                İşlem Geçmişi
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 500 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--divider)' }}>
                    {['ID', 'SAAT', 'KONUM', 'TUTAR', 'DURUM'].map((h) => (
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
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {txs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          padding: 22,
                          textAlign: 'center',
                          color: 'var(--text-muted)',
                          fontSize: 13,
                        }}
                      >
                        Bu kullanıcıya ait işlem bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    txs.map((tx) => (
                      <tr
                        key={tx.id}
                        style={{
                          borderBottom: '1px solid var(--divider)',
                          background:
                            tx.status === 'suspicious' ? 'var(--fraud-soft)' : 'transparent',
                        }}
                      >
                        <td
                          style={{
                            padding: '10px 16px',
                            fontFamily: "'JetBrains Mono', monospace",
                            color: 'var(--accent)',
                            fontSize: 11,
                          }}
                        >
                          #{tx.id}
                        </td>
                        <td
                          style={{
                            padding: '10px 16px',
                            fontFamily: "'JetBrains Mono', monospace",
                            color: 'var(--text-muted)',
                            fontSize: 11,
                          }}
                        >
                          {new Date(tx.created_at).toLocaleTimeString('tr')}
                        </td>
                        <td style={{ padding: '10px 16px', color: 'var(--text-sub)' }}>
                          {tx.location}
                        </td>
                        <td
                          style={{
                            padding: '10px 16px',
                            fontFamily: "'JetBrains Mono', monospace",
                            color: 'var(--text)',
                            fontWeight: 500,
                          }}
                        >
                          ₺{tx.amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '10px 16px' }}>
                          <StatusBadge status={tx.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
