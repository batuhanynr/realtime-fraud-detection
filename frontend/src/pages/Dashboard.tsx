import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { KpiCard } from '../components/KpiCard'
import { FraudRateChart } from '../components/FraudRateChart'
import { LiveTransactionList } from '../components/LiveTransactionList'
import { AlertPanel } from '../components/AlertPanel'

interface Summary {
  total_transactions: number
  suspicious_transactions: number
  fraud_rate: number
  risky_users: number
}

export function Dashboard() {
  const [stats, setStats] = useState<Summary>({
    total_transactions: 0,
    suspicious_transactions: 0,
    fraud_rate: 0,
    risky_users: 0,
  })

  useEffect(() => {
    let cancelled = false

    async function fetchSummary() {
      try {
        const res = await api.get<Summary>('/stats/summary')
        if (!cancelled) setStats(res.data)
      } catch {
        // keep stale data
      }
    }

    fetchSummary()
    const id = setInterval(fetchSummary, 5000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [])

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
      {/* KPIs */}
      <div
        className="kpi-grid"
        style={{
          display: 'grid',
          gap: 10,
        }}
      >
        <KpiCard
          label="İşlem Sayısı"
          value={stats.total_transactions}
          accent="var(--accent)"
          delay={0}
        />
        <KpiCard
          label="Şüpheli İşlem"
          value={stats.suspicious_transactions}
          accent="var(--fraud)"
          pulse
          delay={60}
        />
        <KpiCard
          label="Fraud Oranı"
          value={`%${stats.fraud_rate.toFixed(1)}`}
          accent="var(--fraud)"
          delay={120}
        />
        <KpiCard
          label="Riskli Kullanıcı"
          value={stats.risky_users}
          accent="var(--warn)"
          delay={180}
        />
      </div>

      {/* Chart */}
      <FraudRateChart />

      {/* Bottom row: Live Transactions + Alert Panel */}
      <div
        className="dashboard-bottom-row"
        style={{
          display: 'flex',
          gap: 14,
          flex: 1,
          minHeight: 220,
        }}
      >
        <LiveTransactionList />
        <AlertPanel />
      </div>
    </div>
  )
}
