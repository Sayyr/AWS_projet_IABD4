import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/AuthLayout'
import { useAuth } from '../context/AuthContext'
import { useSubmit } from '../hooks/useSubmit'
import { AuthError } from '../services/auth'

export function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [password, setPassword] = useState('')

  async function login(mail: string, pass: string) {
    try {
      await signIn(mail, pass)
      navigate('/chat', { replace: true })
    } catch (err) {
      if (err instanceof AuthError && err.code === 'UserNotConfirmedException') {
        navigate(`/confirmation?email=${encodeURIComponent(mail)}`)
        return
      }
      throw err
    }
  }

  const { loading, error, onSubmit } = useSubmit(() => login(email, password))

  return (
    <AuthLayout title="Connexion" subtitle="Retrouvez vos salons et vos derniers échanges.">
      <form className="auth-form" onSubmit={onSubmit}>
        {notice && <div className="alert alert-success">{notice}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <div className="field-row">
            <label htmlFor="password">Mot de passe</label>
            <Link to="/mot-de-passe-oublie" className="field-link">
              Mot de passe oublié ?
            </Link>
          </div>
          <input
            id="password"
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
      <p className="auth-switch">
        Pas encore de compte ? <Link to="/inscription">Créer un compte</Link>
      </p>
    </AuthLayout>
  )
}
