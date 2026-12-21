import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Code2, ChevronDown, CircleUserRound, LogOut, Plus, Settings2, UsersRound } from 'lucide-react'
import { useAuth } from '../state/AuthContext'
import { useState } from 'react'

function Avatar({ user, size = 'normal' }) {
  const name = user?.profile?.name || user?.name || user?.email || 'You'
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase()
  return user?.profile?.avatar_url || user?.avatar_url
    ? <img className={`avatar avatar-${size}`} src={user.profile?.avatar_url || user.avatar_url} alt="" />
    : <span className={`avatar avatar-${size}`}>{initials || 'Y'}</span>
}

export function AppShell() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menu, setMenu] = useState(false)
  const title = location.pathname.startsWith('/workspaces/') ? 'Workspace' : 'Your workspaces'
  return <div className="app-shell">
    <aside className="sidebar">
      <Link className="brand" to="/dashboard"><span className="brand-mark"><Code2 size={17} /></span>pairwise<span className="brand-dot">.</span></Link>
      <div className="sidebar-label">WORKSPACE</div>
      <NavLink to="/dashboard" className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}><Code2 size={16} />All workspaces</NavLink>
      <div className="sidebar-label sidebar-lower">YOUR ACCOUNT</div>
      <NavLink to="/profile" className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}><CircleUserRound size={16} />Profile</NavLink>
      <div className="sidebar-bottom"><div className="plan-card"><span className="tiny-orb" />All systems ready<p>Your ideas, in sync.</p></div>
        <button className="profile-menu" onClick={() => setMenu(!menu)}><Avatar user={user} /><span className="profile-copy"><b>{user?.profile?.name || user?.name || 'Your account'}</b><small>{user?.email}</small></span><ChevronDown size={14} />
          {menu && <span className="menu-pop"><Link to="/profile"><Settings2 size={15} />Profile settings</Link><button onClick={async (e) => { e.stopPropagation(); await signOut(); navigate('/') }}><LogOut size={15} />Sign out</button></span>}
        </button>
      </div>
    </aside>
    <main className="main-column">
      <header className="topbar"><div className="crumb"><span>pairwise</span><span className="crumb-slash">/</span><b>{title}</b></div><div className="top-actions"><span className="status-pill"><span className="status-dot" /> Synced</span><Link className="top-avatar" to="/profile"><Avatar user={user} size="small" /></Link></div></header>
      <div className="page-content"><Outlet /></div>
    </main>
  </div>
}

export { Avatar }
