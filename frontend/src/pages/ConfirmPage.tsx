import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthLayout } from '../components/AuthLayout'
import { useSubmit } from '../hooks/useSubmit'
import { authService } from '../services/auth'

export function ConfirmPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [resent, setResent] = useState(false)

  const { loading, error, onSubmit } = useSubmit(async () => {
    await authService.confirmSignUp({ email, code })
    navigate('/connexion', { state: { notice: 'Compte confirmé, vous pouvez vous connecter.', email } })
  })

  const resend = useSubmit(async () => {
    await authService.resendCode(email)
    setResent(true)
  })

  return (
    <AuthLayout title="Confirmer votre compte" subtitle="Saisissez le code à 6 chiffres reçu par e-mail.">
      <form className="auth-form" onSubmit={onSubmit}>
        {(error || resend.error) && <div className="alert alert-error">{error ?? resend.error}</div>}
        {resent && <div className="alert alert-info">Un nouveau code a été envoyé.</div>}

        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="code">Code de vérification</label>
          <input
            id="code"
            className="input input-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>

        <button className="btn btn-primary btn-block" disabled={loading || code.length !== 6}>
          {loading ? 'Vérification…' : 'Confirmer'}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-block"
          disabled={!email || resend.loading}
          onClick={() => void resend.onSubmit()}
        >
          Renvoyer le code
        </button>
      </form>
      <p className="auth-switch">
        <Link to="/connexion">Retour à la connexion</Link>
      </p>
    </AuthLayout>
  )
}
