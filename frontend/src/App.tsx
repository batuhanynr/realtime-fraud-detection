import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { RealtimeProvider } from './contexts/RealtimeContext'
import { Layout } from './components/Layout'
import { Dashboard } from './pages/Dashboard'
import { AlertsPage } from './pages/AlertsPage'
import { UsersPage } from './pages/UsersPage'
import { UserDetail } from './pages/UserDetail'

function App() {
  return (
    <BrowserRouter>
      <RealtimeProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/users/:userId" element={<UserDetail />} />
          </Route>
        </Routes>
      </RealtimeProvider>
    </BrowserRouter>
  )
}

export default App
