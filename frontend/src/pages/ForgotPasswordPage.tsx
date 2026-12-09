import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/AuthLayout'
import { PasswordRules } from '../components/PasswordRules'
import { useSubmit } from '../hooks/useSubmit'
import { authService, passwordProblems } from '../services/auth'

/** Flux Cognito ForgotPassword puis ConfirmForgotPassword. */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')

  const request = useSubmit(async () => {
    await authService.forgotPassword(email)
    setStep('reset')
  })

  const reset = useSubmit(async () => {
    await authService.confirmForgotPassword({ email, code, newPassword: password })
    navigate('/connexion', { state: { notice: 'Mot de passe modifié, vous pouvez vous connecter.', email } })
  })

  if (step === 'email') {
    return (
      <AuthLayout title="Mot de passe oublié" subtitle="Nous vous enverrons un code pour le réinitialiser.">
        <form className="auth-form" onSubmit={request.onSubmit}>
          {request.error && <div className="alert alert-error">{request.error}</div>}
          <div className="field">
            <label htmlFor="email">E-mail du compte</label>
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
          <button className="btn btn-primary btn-block" disabled={request.loading}>
            {request.loading ? 'Envoi…' : 'Envoyer le code'}
          </button>
        </form>
        <p className="auth-switch">
          <Link to="/connexion">Retour à la connexion</Link>
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Nouveau mot de passe" subtitle={`Code envoyé à ${email}.`}>
      <form className="auth-form" onSubmit={reset.onSubmit}>
        {reset.error && <div className="alert alert-error">{reset.error}</div>}
        <div className="field">
          <label htmlFor="code">Code de vérification</label>
          <input
            id="code"
            className="input input-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <div className="field">
          <label htmlFor="password">Nouveau mot de passe</label>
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
        <button
          className="btn btn-primary btn-block"
          disabled={reset.loading || code.length !== 6 || passwordProblems(password).length > 0}
        >
          {reset.loading ? 'Enregistrement…' : 'Changer le mot de passe'}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setStep('email')}>
          Changer d’e-mail
        </button>
      </form>
    </AuthLayout>
  )
}
