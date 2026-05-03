export type TransactionStatus = 'approved' | 'suspicious'

export interface Transaction {
  id: number
  user_id: string
  amount: number
  location: string
  status: TransactionStatus
  created_at: string
}

export interface FraudAlert {
  fraud_event_id: number
  transaction_id: number
  user_id: string
  violations: {
    velocity: boolean
    amount: boolean
    location: boolean
  }
  detected_at: string
}

export interface FraudEvent {
  id: number
  transaction_id: number
  velocity_violation: boolean
  amount_violation: boolean
  location_violation: boolean
  detected_at: string
}
