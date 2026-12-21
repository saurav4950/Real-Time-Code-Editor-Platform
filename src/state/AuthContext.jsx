import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let live = true
    if (!getToken()) { setLoading(false); return }
    api('/api/auth/me').then((currentUser) => { if (live) setUser(currentUser) }).catch(() => { setToken(null); if (live) setUser(null) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])
  const value = useMemo(() => ({
    user, loading,
    async signOut() { setToken(null); setUser(null) },
    setUser,
  }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
