import { createContext, useContext } from 'react'
import type { FraudAlert, Transaction } from '../types'

interface RealtimeContextValue {
  transactions: Transaction[]
  alerts: FraudAlert[]
  txConnected: boolean
  alertsConnected: boolean
}

export const RealtimeContext = createContext<RealtimeContextValue | null>(null)

export function useRealtime() {
  const ctx = useContext(RealtimeContext)
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider')
  return ctx
}
