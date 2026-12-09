import type { ConnectionStatus } from '../../types/domain'

const LABELS: Record<ConnectionStatus, string> = {
  idle: 'Hors ligne',
  connecting: 'Connexion…',
  open: 'Connecté',
  reconnecting: 'Reconnexion…',
  closed: 'Déconnecté',
}

/** État du WebSocket, toujours accompagné d'un libellé (jamais la couleur seule). */
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  return (
    <span className={`conn-badge conn-${status}`} role="status" aria-live="polite">
      <span className="conn-dot" aria-hidden="true" />
      {LABELS[status]}
    </span>
  )
}
