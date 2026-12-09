import type { TypingUser } from '../../hooks/useChat'

export function TypingIndicator({ users }: { users: TypingUser[] }) {
  let label = ''
  if (users.length === 1) label = `${users[0].username} est en train d’écrire`
  else if (users.length === 2) label = `${users[0].username} et ${users[1].username} écrivent`
  else if (users.length > 2) label = 'Plusieurs personnes écrivent'

  return (
    <div className="typing" aria-live="polite">
      {label && (
        <>
          <span className="typing-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          {label}…
        </>
      )}
    </div>
  )
}
