import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Code2, Sparkles } from 'lucide-react'
import { api, setToken } from '../lib/api'
import { useAuth } from '../state/AuthContext'
import { Button, Field, Notice } from '../components/ui'

function AuthFrame({ title, eyebrow, children, footer }) {
  return <main className="auth-screen"><Link to="/" className="auth-back"><ArrowLeft size={15} />Back to home</Link>
    <Link className="brand auth-brand" to="/"><span className="brand-mark"><Code2 size={17} /></span>pairwise<span className="brand-dot">.</span></Link>
    <div className="auth-card"><div className="auth-orb"><Sparkles size={18} /></div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p className="auth-sub">A shared space for the work you care about.</p>{children}</div>
    <div className="auth-footer">{footer}</div>
  </main>
}

function nextPath(location) { return location.state?.from ? `${location.state.from.pathname}${location.state.from.search || ''}` : '/dashboard' }

export function LoginPage() {
  const { setUser } = useAuth(); const navigate = useNavigate(); const location = useLocation()
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true)
    try { const result = await api('/api/auth/login', { method: 'POST', body: { email, password } }); setToken(result.token); setUser(result.user); navigate(nextPath(location), { replace: true }) }
    catch (e) { setError(e.message || 'Could not sign in. Check your details and try again.') } finally { setBusy(false) }
  }
  return <AuthFrame eyebrow="WELCOME BACK" title="Pick up where you left off." footer={<>New to Pairwise? <Link to="/signup" state={location.state}>Create an account <ArrowRight size={13} /></Link></>}>
    <Notice>{error}</Notice><form className="auth-form" onSubmit={submit}><Field label="Email address" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <Field label="Password" type="password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      <Button className="auth-submit" loading={busy}>Sign in <ArrowRight size={15} /></Button>
    </form>
  </AuthFrame>
}

export function SignupPage() {
  const { setUser } = useAuth(); const navigate = useNavigate(); const location = useLocation()
  const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true)
    try { const result = await api('/api/auth/signup', { method: 'POST', body: { email, password, name } }); setToken(result.token); setUser(result.user); navigate(nextPath(location), { replace: true }) }
    catch (e) { setError(e.message || 'Could not create your account. Please try again.') } finally { setBusy(false) }
  }
  return <AuthFrame eyebrow="MAKE A LITTLE SPACE" title="Build something together." footer={<>Already have an account? <Link to="/login" state={location.state}>Sign in <ArrowRight size={13} /></Link></>}>
    <Notice>{error}</Notice><form className="auth-form" onSubmit={submit}>
      <Field label="Your name" placeholder="Alex Morgan" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
      <Field label="Email address" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <Field label="Password" type="password" placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required autoComplete="new-password" />
      <Button className="auth-submit" loading={busy}>Create account <ArrowRight size={15} /></Button>
    </form>
  </AuthFrame>
}
