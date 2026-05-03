import axios from 'axios'
import type { Transaction, FraudEvent } from '../types'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const api = axios.create({
  baseURL: API_URL,
  timeout: 10000,
})

export const apiUrl = API_URL

export async function fetchUserTransactions(userId: string): Promise<Transaction[]> {
  const r = await api.get<Transaction[]>(`/users/${userId}/transactions`)
  return r.data
}

export async function fetchFrauds(params?: {
  start_time?: string
  end_time?: string
}): Promise<FraudEvent[]> {
  const r = await api.get<FraudEvent[]>('/frauds', { params })
  return r.data
}
