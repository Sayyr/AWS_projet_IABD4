import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/AuthLayout'
import { PasswordRules } from '../components/PasswordRules'
import { useSubmit } from '../hooks/useSubmit'
import { authService, passwordProblems } from '../services/auth'

export function SignupPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  const { loading, error, onSubmit } = useSubmit(async () => {
    if (!/^[\p{L}0-9_.-]{2,24}$/u.test(username.trim())) {
      throw new Error('Pseudo : 2 à 24 caractères (lettres, chiffres, . _ -).')
    }
    if (password !== confirm) throw new Error('Les mots de passe ne correspondent pas.')
    await authService.signUp({ username, email, password })
    navigate(`/confirmation?email=${encodeURIComponent(email.trim().toLowerCase())}`)
  })

  const mismatch = confirm.length > 0 && confirm !== password

  return (
    <AuthLayout title="Créer un compte" subtitle="Un code de confirmation vous sera envoyé par e-mail.">
      <form className="auth-form" onSubmit={onSubmit}>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="field">
          <label htmlFor="username">Pseudo</label>
          <input
            id="username"
            className="input"
            autoComplete="username"
            required
            maxLength={24}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <span className="hint">Visible par les membres des salons.</span>
        </div>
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
          <label htmlFor="password">Mot de passe</label>
          <input
            id="password"
            className="input"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PasswordRules password={password} />
        </div>
        <div className="field">
          <label htmlFor="confirm">Confirmer le mot de passe</label>
          <input
            id="confirm"
            className="input"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch}
          />
          {mismatch && <span className="hint hint-error">Les mots de passe ne correspondent pas.</span>}
        </div>

        <button
          className="btn btn-primary btn-block"
          disabled={loading || passwordProblems(password).length > 0 || mismatch}
        >
          {loading ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
      <p className="auth-switch">
        Déjà inscrit ? <Link to="/connexion">Se connecter</Link>
      </p>
    </AuthLayout>
  )
}
