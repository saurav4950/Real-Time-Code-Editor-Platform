import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Clock3, Code2, FolderOpen, Plus, Sparkles, Trash2, Users2 } from 'lucide-react'
import { useAuth } from '../state/AuthContext'
import { api } from '../lib/api'
import { createWorkspace, deleteWorkspace, listWorkspaces } from '../lib/data'
import { Avatar } from '../components/shell'
import { Button, Empty, Field, Notice, Spinner } from '../components/ui'

const accents = ['#d5edbb', '#e5d9ff', '#f8dfb6', '#cce6f2']
export function DashboardPage() {
  const { user } = useAuth(); const [workspaces, setWorkspaces] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [modal, setModal] = useState(false); const [name, setName] = useState(''); const [busy, setBusy] = useState(false)
  async function refresh() { setLoading(true); try { setWorkspaces(await listWorkspaces()); setError('') } catch (e) { setError(e.message) } finally { setLoading(false) } }
  useEffect(() => { refresh() }, [user?.id])
  async function create(e) { e.preventDefault(); setBusy(true); setError(''); try { await createWorkspace(name.trim()); setName(''); setModal(false); await refresh() } catch (e) { setError(e.message) } finally { setBusy(false) } }
  async function remove(ws) { if (!window.confirm(`Delete “${ws.name}” and all its files? This cannot be undone.`)) return; try { await deleteWorkspace(ws.id); setWorkspaces((rows) => rows.filter((w) => w.id !== ws.id)) } catch (e) { setError(e.message) } }
  const firstName = user?.profile?.name?.split(' ')[0] || user?.name?.split(' ')[0] || 'there'
  return <div className="dashboard-page"><div className="page-heading"><div><span className="eyebrow">YOUR STUDIO</span><h1>A good day to make something, {firstName}.</h1><p>Your shared spaces, all in one place.</p></div><Button onClick={() => setModal(true)}><Plus size={17} /> New workspace</Button></div>
    <Notice>{error}</Notice><div className="dash-summary"><div><span>YOUR WORKSPACES</span><b>{workspaces.length.toString().padStart(2, '0')}</b></div><div><span>COLLABORATORS</span><b><Users2 size={19} /> <i>Ready to invite</i></b></div><div><span>LAST OPENED</span><b><Clock3 size={18} /> {workspaces[0] ? 'Recently' : 'Just getting started'}</b></div></div>
    <div className="section-heading"><div><h2>All workspaces <span>{workspaces.length}</span></h2><p>Pick up where you left off, or start a new space.</p></div><button className="sort-button">Recently updated <span>⌄</span></button></div>
    {loading ? <Spinner /> : workspaces.length ? <div className="workspace-grid">{workspaces.map((ws, i) => <article className="workspace-card" key={ws.id}><div className="card-cover" style={{ '--cover': accents[i % accents.length] }}><span className="cover-glyph"><Code2 size={27} /></span><span className="role-chip">{ws.role}</span><button className="card-delete" title="Delete workspace" onClick={() => remove(ws)}><Trash2 size={15} /></button><span className="cover-orbit orbit-one" /><span className="cover-orbit orbit-two" /></div><Link className="card-content" to={`/workspaces/${ws.id}`}><span className="card-meta">WORKSPACE <span>·</span> {new Date(ws.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><h3>{ws.name}</h3><p>Open your shared editor and keep things moving.</p><div className="card-bottom"><div className="mini-avatars"><Avatar user={user} size="tiny" /><span className="avatar avatar-tiny add-person"><Plus size={12} /></span></div><span>Open workspace <ArrowRight size={14} /></span></div></Link></article>)}</div> : <Empty icon={FolderOpen} title="Your first space starts here.">Make a workspace for a project, a lesson, or that idea you want to try.</Empty>}
    {modal && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setModal(false)}><form className="modal-card" onSubmit={create}><button type="button" className="modal-close" onClick={() => setModal(false)}>×</button><div className="auth-orb"><Sparkles size={18} /></div><span className="eyebrow">NEW WORKSPACE</span><h2>Give your next idea a place.</h2><p>We’ll add a tiny starter project so your editor is ready when you are.</p><Field label="Workspace name" autoFocus maxLength={80} placeholder="e.g. Tiny garden" value={name} onChange={(e) => setName(e.target.value)} required /><Notice>{error}</Notice><div className="modal-actions"><Button variant="quiet" type="button" onClick={() => setModal(false)}>Cancel</Button><Button loading={busy}>Create workspace <ArrowRight size={15} /></Button></div></form></div>}
  </div>
}

export function ProfilePage() {
  const { user, setUser } = useAuth(); const [name, setName] = useState(user?.profile?.name || user?.name || ''); const [notice, setNotice] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  async function save(e) { e.preventDefault(); setBusy(true); setNotice(''); setError(''); try { const updated = await api('/api/auth/profile', { method: 'PATCH', body: { name } }); setUser(updated); setNotice('Your profile is up to date.') } catch (e) { setError(e.message) } finally { setBusy(false) } }
  return <div className="settings-page"><div className="page-heading"><div><span className="eyebrow">YOUR ACCOUNT</span><h1>A little about you.</h1><p>Make your profile feel like yours.</p></div></div><div className="settings-card profile-settings"><div className="profile-large"><Avatar user={user} size="large" /><div><b>{user?.email}</b><span>Account email</span></div></div><form className="settings-form" onSubmit={save}><Field label="Display name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /><Field label="Email address" value={user?.email || ''} readOnly /><Notice>{error}</Notice><Notice type="success">{notice}</Notice><Button loading={busy}>Save profile</Button></form></div></div>
}
