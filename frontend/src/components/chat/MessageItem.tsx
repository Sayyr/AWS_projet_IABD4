import type { DisplayMessage } from '../../hooks/useChat'
import { formatFull, formatTime } from '../../lib/format'
import { Avatar } from '../Avatar'

interface Props {
  message: DisplayMessage
  /** Premier message d'une suite du même auteur : affiche avatar et nom. */
  head: boolean
  own: boolean
  onImageClick: (url: string) => void
}

export function MessageItem({ message, head, own, onImageClick }: Props) {
  const classes = ['msg', head ? 'msg-head' : 'msg-cont', own ? 'msg-own' : '']
  if (message.pending) classes.push('msg-pending')
  if (message.failed) classes.push('msg-failed')

  return (
    <article className={classes.join(' ')}>
      <div className="msg-gutter">
        {head ? (
          <Avatar name={message.username} size={36} />
        ) : (
          <time className="msg-hover-time" dateTime={message.sentAt} title={formatFull(message.sentAt)}>
            {formatTime(message.sentAt)}
          </time>
        )}
      </div>
      <div className="msg-body">
        {head && (
          <header className="msg-meta">
            <span className="msg-author">{message.username}</span>
            {own && <span className="msg-you">vous</span>}
            <time dateTime={message.sentAt} title={formatFull(message.sentAt)}>
              {formatTime(message.sentAt)}
            </time>
          </header>
        )}
        {message.content && <p className="msg-text">{message.content}</p>}
        {message.attachment?.kind === 'image' && (
          <button className="msg-image" onClick={() => onImageClick(message.attachment!.url)}>
            <img src={message.attachment.url} alt={message.attachment.name ?? 'Image envoyée'} />
          </button>
        )}
        {message.pending && <span className="msg-state">Envoi…</span>}
        {message.failed && <span className="msg-state msg-state-error">Non envoyé (connexion perdue)</span>}
      </div>
    </article>
  )
}
