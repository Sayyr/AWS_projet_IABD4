import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DisplayMessage } from '../../hooks/useChat'
import { dayKey, formatDay } from '../../lib/format'
import type { Room } from '../../types/domain'
import { ArrowDownIcon } from '../Icons'
import { MessageItem } from './MessageItem'

const GROUP_WINDOW_MS = 5 * 60 * 1000
const STICK_THRESHOLD_PX = 120

interface Props {
  room: Room
  messages: DisplayMessage[]
  loaded: boolean
  currentUserId: string
}

/**
 * Fil de discussion : séparateurs de jour, regroupement par auteur, défilement automatique.
 * Monté avec key={room.id} : changer de salon repart d'un état neuf.
 */
export function MessageList({ room, messages, loaded, currentUserId }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const [unseen, setUnseen] = useState(0)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const lastCount = useRef(0)
  const lastScrollTop = useRef(0)

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const added = messages.length - lastCount.current
    lastCount.current = messages.length
    const lastIsMine = messages.at(-1)?.userId === currentUserId
    if (stickToBottom.current || lastIsMine) {
      el.scrollTop = el.scrollHeight
      setUnseen(0)
    } else if (added > 0) {
      setUnseen((n) => n + added)
    }
  }, [messages, currentUserId])

  // Seul un défilement vers le haut décroche le fil du bas : du contenu qui grandit sous
  // nos pieds (image qui se charge) ne doit pas être pris pour une action de l'utilisateur.
  function onScroll() {
    const el = scroller.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX
    const scrolledUp = el.scrollTop < lastScrollTop.current - 2
    lastScrollTop.current = el.scrollTop
    if (nearBottom) {
      stickToBottom.current = true
      setUnseen(0)
    } else if (scrolledUp) {
      stickToBottom.current = false
    }
  }

  // Le contenu grandit sans nouveau message (image chargée…) : on reste collé en bas si on y était…
  useEffect(() => {
    const inner = content.current
    if (!inner) return
    const ro = new ResizeObserver(() => {
      const el = scroller.current
      if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(inner)
    // … ou quand le fil rétrécit (bandeau de reconnexion, zone de saisie qui s'agrandit).
    if (scroller.current) ro.observe(scroller.current)
    return () => ro.disconnect()
  }, [loaded])

  function jumpToBottom() {
    const el = scroller.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    setUnseen(0)
  }

  return (
    <div className="thread">
      <div className="thread-scroll" ref={scroller} onScroll={onScroll}>
        {!loaded ? (
          <ThreadSkeleton />
        ) : (
          <div ref={content}>
            <div className="thread-intro">
              <span className="thread-intro-icon">{room.icon}</span>
              <h3>Bienvenue dans #{room.name}</h3>
              <p className="muted">
                {room.description}. Les 50 derniers messages sont chargés à l’arrivée dans le salon.
              </p>
            </div>
            {messages.map((m, i) => {
              const prev = messages[i - 1]
              const newDay = !prev || dayKey(prev.sentAt) !== dayKey(m.sentAt)
              const head =
                newDay ||
                prev.userId !== m.userId ||
                new Date(m.sentAt).getTime() - new Date(prev.sentAt).getTime() > GROUP_WINDOW_MS
              return (
                <Fragment key={m.messageId}>
                  {newDay && (
                    <div className="day-sep" role="separator">
                      <span>{formatDay(m.sentAt)}</span>
                    </div>
                  )}
                  <MessageItem message={m} head={head} own={m.userId === currentUserId} onImageClick={setLightbox} />
                </Fragment>
              )
            })}
          </div>
        )}
      </div>

      {unseen > 0 && (
        <button className="jump-bottom" onClick={jumpToBottom}>
          <ArrowDownIcon size={16} />
          {unseen} nouveau{unseen > 1 ? 'x' : ''} message{unseen > 1 ? 's' : ''}
        </button>
      )}

      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="Aperçu de l’image">
          <img src={lightbox} alt="" />
        </div>
      )}
    </div>
  )
}

function ThreadSkeleton() {
  return (
    <div className="thread-skeleton" aria-label="Chargement de l’historique">
      {[70, 45, 85, 55, 65].map((w, i) => (
        <div key={i} className="skeleton-row">
          <span className="skeleton-avatar" />
          <span className="skeleton-lines">
            <span className="skeleton-line" style={{ width: '18%' }} />
            <span className="skeleton-line" style={{ width: `${w}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}
