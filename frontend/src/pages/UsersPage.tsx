import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Icon } from '../components/Icons'

export function UsersPage() {
  const [userInput, setUserInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async () => {
    const trimmed = userInput.trim()
    if (!trimmed) return
    setError(null)
    setLoading(true)
    try {
      await api.get(`/users/${trimmed}`)
      navigate(`/users/${trimmed}`)
    } catch {
      setError('Kullanıcı bulunamadı')
    } finally {
      setLoading(false)
    }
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
      {/* Search */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--card-border)',
          borderRadius: 8,
          padding: '16px 18px',
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--text)',
            marginBottom: 10,
          }}
        >
          Kullanıcı Ara
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flex: 1,
              background: 'var(--input-bg)',
              border: `1px solid ${error ? 'var(--fraud)' : 'var(--input-border)'}`,
              borderRadius: 6,
              padding: '8px 12px',
            }}
          >
            <Icon name="search" size={13} color="var(--text-muted)" />
            <input
              value={userInput}
              onChange={(e) => { setUserInput(e.target.value); setError(null) }}
              placeholder="user_id gir…"
              style={{
                background: 'none',
                border: 'none',
                outline: 'none',
                color: 'var(--text)',
                fontSize: 13,
                width: '100%',
                fontFamily: "'JetBrains Mono', monospace",
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </div>
          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              padding: '8px 20px',
              borderRadius: 6,
              border: 'none',
              background: 'var(--accent)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.6 : 1,
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.opacity = '0.82' }}
            onMouseLeave={(e) => { if (!loading) e.currentTarget.style.opacity = '1' }}
          >
            {loading ? '…' : 'Aç'}
          </button>
        </div>
        {error && (
          <div style={{ marginTop: 6, fontSize: 12, color: 'var(--fraud)', fontFamily: "'JetBrains Mono', monospace" }}>
            {error}
          </div>
        )}
      </div>

      {/* Info */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--card-border)',
          borderRadius: 8,
          padding: '24px 18px',
          textAlign: 'center',
          color: 'var(--text-muted)',
          fontSize: 13,
        }}
      >
        Bir kullanıcı ID'si girerek detaylı analiz ve işlem geçmişini görüntüleyin.
      </div>
    </div>
  )
}
