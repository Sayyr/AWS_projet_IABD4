import type { ReactNode } from 'react'
import { isMock } from '../config'
import { MOCK_CODE } from '../services/auth/mockAuth'
import { Logo } from './Logo'
import { ThemePicker } from './ThemePicker'

const HIGHLIGHTS = [
  { title: 'Temps réel', text: 'Messages livrés au salon en moins d’une seconde via WebSocket.' },
  { title: 'Sans serveur', text: 'API Gateway, Lambda et DynamoDB : le coût suit l’usage réel.' },
  { title: 'Analysable', text: 'Chaque message rejoint un data lake S3 interrogé par Athena.' },
]

/** Mise en page commune des écrans d'authentification. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-brand">
        <Logo />
        <div className="auth-brand-body">
          <h1>La messagerie de la promo, sans serveur à administrer.</h1>
          <ul className="auth-highlights">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title}>
                <strong>{h.title}</strong>
                <span>{h.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="auth-brand-foot">Projet Cloud & Data sur AWS · ESGI IA-BD 2026-2027</p>
      </aside>

      <section className="auth-panel">
        <div className="auth-topbar">
          <ThemePicker placement="below" />
        </div>
        <div className="auth-card">
          <header>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </header>
          {children}
          {isMock && (
            <p className="auth-mock-note">
              Mode simulé : aucun e-mail n’est envoyé, le code de vérification est toujours <code>{MOCK_CODE}</code>.
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
