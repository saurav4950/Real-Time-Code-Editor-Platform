import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './state/AuthContext'
import { Spinner } from './components/ui'
import { AppShell } from './components/shell'
import Landing from './pages/Landing'
import { LoginPage, SignupPage } from './pages/AuthPages'
import { DashboardPage, ProfilePage } from './pages/Dashboard'
import { MembersPage, InvitePage, WorkspaceSettingsPage } from './pages/WorkspaceSettings'

const WorkspacePage = lazy(() => import('./pages/Workspace').then((module) => ({ default: module.WorkspacePage })))

function Guard({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  return user ? children : <Navigate to="/login" replace state={{ from: location }} />
}
function PublicOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  return user ? <Navigate to="/dashboard" replace /> : children
}

export default function App() {
  return <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
    <Route path="/signup" element={<PublicOnly><SignupPage /></PublicOnly>} />
    <Route element={<Guard><AppShell /></Guard>}>
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/workspaces/:workspaceId" element={<Suspense fallback={<Spinner />}><WorkspacePage /></Suspense>} />
      <Route path="/workspaces/:workspaceId/settings" element={<WorkspaceSettingsPage />} />
      <Route path="/workspaces/:workspaceId/members" element={<MembersPage />} />
      <Route path="/workspaces/:workspaceId/invite" element={<InvitePage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
}
