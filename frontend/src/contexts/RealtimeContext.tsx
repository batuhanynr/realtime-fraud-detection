import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Transaction, FraudAlert } from '../types'
import { apiUrl } from '../lib/api'

const MAX_TX = 100
const MAX_ALERTS = 50

interface RealtimeContextValue {
  transactions: Transaction[]
  alerts: FraudAlert[]
  txConnected: boolean
  alertsConnected: boolean
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null)

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [alerts, setAlerts] = useState<FraudAlert[]>([])
  const [txConnected, setTxConnected] = useState(false)
  const [alertsConnected, setAlertsConnected] = useState(false)
  const txEsRef = useRef<EventSource | null>(null)
  const alertEsRef = useRef<EventSource | null>(null)

  useEffect(() => {
    const txEs = new EventSource(`${apiUrl}/stream/transactions`)
    txEsRef.current = txEs
    txEs.addEventListener('transaction', (e: MessageEvent) => {
      const tx: Transaction = JSON.parse(e.data)
      setTransactions((prev) => [tx, ...prev].slice(0, MAX_TX))
    })
    txEs.onopen = () => setTxConnected(true)
    txEs.onerror = () => setTxConnected(false)

    const alertEs = new EventSource(`${apiUrl}/stream/frauds`)
    alertEsRef.current = alertEs
    alertEs.addEventListener('fraud', (e: MessageEvent) => {
      const alert: FraudAlert = JSON.parse(e.data)
      setAlerts((prev) => [alert, ...prev].slice(0, MAX_ALERTS))
      // Promote matching transaction to suspicious in live list
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === alert.transaction_id ? { ...t, status: 'suspicious' } : t,
        ),
      )
    })
    alertEs.onopen = () => setAlertsConnected(true)
    alertEs.onerror = () => setAlertsConnected(false)

    return () => {
      txEs.close()
      alertEs.close()
    }
  }, [])

  return (
    <RealtimeContext.Provider value={{ transactions, alerts, txConnected, alertsConnected }}>
      {children}
    </RealtimeContext.Provider>
  )
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext)
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider')
  return ctx
}
