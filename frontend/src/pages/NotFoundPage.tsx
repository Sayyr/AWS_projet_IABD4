import { Link } from 'react-router-dom'
import { LogoMark } from '../components/Logo'

export function NotFoundPage() {
  return (
    <div className="not-found">
      <LogoMark size={56} />
      <h1>Page introuvable</h1>
      <p className="muted">La huppe a cherché partout, sans succès.</p>
      <Link to="/" className="btn btn-primary">
        Retour à l’accueil
      </Link>
    </div>
  )
}
