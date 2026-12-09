import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { authService } from '../services/auth'
import type { Session } from '../types/domain'

interface AuthValue {
  session: Session | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => authService.currentSession())

  const signIn = useCallback(async (email: string, password: string) => {
    setSession(await authService.signIn({ email, password }))
  }, [])

  const signOut = useCallback(async () => {
    await authService.signOut()
    setSession(null)
  }, [])

  // Jeton à durée limitée : on renvoie vers la connexion à son expiration.
  useEffect(() => {
    if (!session) return
    const timer = setTimeout(() => void signOut(), Math.max(0, session.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session, signOut])

  return <AuthContext.Provider value={{ session, signIn, signOut }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return value
}
