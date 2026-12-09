import type { Member } from '../../types/contract'
import { Avatar } from '../Avatar'

/** Membres connectés au salon (événement `presence` du contrat). */
export function MembersPanel({ members, currentUserId }: { members: Member[]; currentUserId: string }) {
  const sorted = [...members].sort((a, b) => {
    if (a.userId === currentUserId) return -1
    if (b.userId === currentUserId) return 1
    return a.username.localeCompare(b.username, 'fr')
  })

  return (
    <aside className="members" aria-label="Membres en ligne">
      <header className="members-header">
        <h2>En ligne</h2>
        <span className="rooms-count">{members.length}</span>
      </header>
      {members.length === 0 ? (
        <p className="members-empty muted">Personne pour l’instant.</p>
      ) : (
        <ul className="members-list">
          {sorted.map((m) => (
            <li key={m.userId} className="member">
              <Avatar name={m.username} size={30} online />
              <span className="member-name">{m.username}</span>
              {m.userId === currentUserId && <span className="msg-you">vous</span>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
