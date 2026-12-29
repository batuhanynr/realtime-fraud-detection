import { useState, useEffect } from 'react'
import { Outlet, Link, useLocation } from 'react-router-dom'
import { useRealtime } from '../contexts/realtime'
import { Icon } from './Icons'

const NAV_ITEMS = [
  { id: '/', label: 'Dashboard', icon: 'dashboard' as const },
  { id: '/alerts', label: 'Fraud Alerts', icon: 'alerts' as const },
  { id: '/users', label: 'Users', icon: 'user' as const },
]

const SCREEN_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/alerts': 'Fraud Alerts',
  '/users': 'Users',
}

function useIsMobile() {
  const [mobile, setMobile] = useState(window.innerWidth < 768)
  useEffect(() => {
    const handler = () => setMobile(window.innerWidth < 768)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])
  return mobile
}

export function Layout() {
  const { txConnected, alertsConnected, alerts } = useRealtime()
  const location = useLocation()
  const isMobile = useIsMobile()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(true)

  const currentPath = location.pathname
  const [previousPath, setPreviousPath] = useState(currentPath)
  if (previousPath !== currentPath) {
    setPreviousPath(currentPath)
    setMobileMenuOpen(false)
  }
  const pageTitle =
    SCREEN_TITLES[currentPath] ||
    (currentPath.startsWith('/users/') ? 'User Detail' : 'Dashboard')

  return (
    <div
      className={darkMode ? '' : 'light-theme'}
      style={{
        height: '100dvh',
        display: 'flex',
        background: 'var(--bg)',
        color: 'var(--text)',
        fontFamily: "'Inter', sans-serif",
        transition: 'background 0.25s, color 0.25s',
      }}
    >
      {/* Mobile overlay */}
      {isMobile && mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 90,
          }}
        />
      )}

      {/* Sidebar */}
      <div
        style={{
          width: isMobile ? 240 : collapsed ? 56 : 240,
          flexShrink: 0,
          background: 'var(--sidebar)',
          borderRight: '1px solid var(--sidebar-border)',
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          transition: 'width 0.22s ease, transform 0.22s ease',
          overflow: 'hidden',
          ...(isMobile
            ? {
                position: 'fixed',
                left: 0,
                top: 0,
                zIndex: 100,
                transform: mobileMenuOpen ? 'translateX(0)' : 'translateX(-100%)',
              }
            : {}),
        }}
      >
        {/* Logo row */}
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            padding: collapsed && !isMobile ? '0 16px' : '0 18px',
            borderBottom: '1px solid var(--sidebar-border)',
            gap: 10,
            flexShrink: 0,
          }}
        >
          {(!collapsed || isMobile) && (
            <span
              style={{
                flex: 1,
                fontWeight: 700,
                fontSize: 17,
                letterSpacing: '-0.03em',
                color: 'var(--text)',
                whiteSpace: 'nowrap',
              }}
            >
              FraudDetect
            </span>
          )}
          {!isMobile && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: 'transparent',
                color: 'var(--text-muted)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Icon
                name={collapsed ? 'sidebarOpen' : 'sidebarClose'}
                size={18}
                color="var(--text-muted)"
              />
            </button>
          )}
          {isMobile && (
            <button
              onClick={() => setMobileMenuOpen(false)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: 'transparent',
                color: 'var(--text-muted)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Nav */}
        <nav style={{ padding: collapsed && !isMobile ? '12px 8px' : '12px 10px', flex: 1 }}>
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.id === '/'
                ? currentPath === '/'
                : currentPath.startsWith(item.id)
            const alertCount = item.id === '/alerts' ? alerts.length : 0
            const alertLabel = alertCount >= 50 ? '50+' : alertCount

            return (
              <Link
                key={item.id}
                to={item.id}
                title={collapsed && !isMobile ? item.label : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 11,
                  width: '100%',
                  padding: collapsed && !isMobile ? '11px 10px' : '11px 14px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  marginBottom: 4,
                  justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                  background: isActive ? 'var(--accent-soft)' : 'transparent',
                  color: isActive ? 'var(--accent)' : 'var(--text-sub)',
                  transition: 'all 0.12s',
                  fontSize: 15,
                  fontWeight: isActive ? 600 : 400,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  position: 'relative',
                  textDecoration: 'none',
                }}
              >
                <Icon
                  name={item.icon}
                  size={18}
                  color={isActive ? 'var(--accent)' : 'var(--text-sub)'}
                />
                {(!collapsed || isMobile) && <span style={{ flex: 1 }}>{item.label}</span>}
                {(!collapsed || isMobile) && alertCount > 0 && (
                  <span
                    style={{
                      background: 'var(--fraud)',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '2px 6px',
                      borderRadius: 9,
                      fontFamily: "'JetBrains Mono', monospace",
                    }}
                  >
                    {alertLabel}
                  </span>
                )}
                {collapsed && !isMobile && alertCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'var(--fraud)',
                    }}
                  />
                )}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Main content area */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          minWidth: 0,
        }}
      >
        {/* Header */}
        <div
          style={{
            height: 56,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            padding: isMobile ? '0 16px' : '0 22px',
            borderBottom: '1px solid var(--divider)',
            background: 'var(--header)',
            backdropFilter: 'blur(10px)',
            gap: 12,
          }}
        >
          {/* Mobile hamburger */}
          {isMobile && (
            <button
              onClick={() => setMobileMenuOpen(true)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: 'transparent',
                color: 'var(--text-sub)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 4,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          )}

          <span style={{ flex: 1, fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>
            {pageTitle}
          </span>

          {/* Connection status dots */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginRight: 4 }}>
            <ConnectionDot label="tx" connected={txConnected} />
            <ConnectionDot label="alerts" connected={alertsConnected} />
          </div>

          {/* Dark mode toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              border: '1px solid var(--card-border)',
              background: 'var(--input-bg)',
              color: 'var(--text-sub)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={darkMode ? 'sun' : 'moon'} size={15} color="var(--text-sub)" />
          </button>
        </div>

        {/* Page content */}
        <Outlet />
      </div>
    </div>
  )
}

function ConnectionDot({ label, connected }: { label: string; connected: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: connected ? 'var(--safe)' : 'var(--fraud)',
          display: 'inline-block',
        }}
      />
      <span
        style={{
          fontSize: 12,
          color: 'var(--text-muted)',
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        {label}
      </span>
    </div>
  )
}
