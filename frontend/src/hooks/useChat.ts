import { useCallback, useEffect, useRef, useState } from 'react'
import { chatClient } from '../services/chat'
import { isMock } from '../config'
import type { Attachment, ChatMessage, Member, RoomId, ServerEvent } from '../types/contract'
import type { ConnectionStatus, Session } from '../types/domain'

export interface DisplayMessage extends ChatMessage {
  /** Message optimiste pas encore confirmé par le back. */
  pending?: boolean
  /** Perdu pendant une coupure : à renvoyer. */
  failed?: boolean
}

export interface TypingUser {
  userId: string
  username: string
}

const TYPING_DISPLAY_MS = 3500
const TYPING_THROTTLE_MS = 2000

/**
 * État du chat pour le salon courant : connexion, historique, présence, frappe.
 * Toute la logique réseau est dans ChatClient ; ce hook ne fait que de l'état React.
 */
export function useChat(session: Session, roomId: RoomId) {
  const [status, setStatus] = useState<ConnectionStatus>(chatClient.getStatus())
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [typing, setTyping] = useState<TypingUser[]>([])
  const [error, setError] = useState<string | null>(null)
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const lastTypingSent = useRef(0)
  const roomRef = useRef(roomId)

  // Connexion pour la durée de la session.
  useEffect(() => {
    const offStatus = chatClient.onStatus(setStatus)
    chatClient.connect(session.idToken)
    return () => {
      offStatus()
      chatClient.disconnect()
    }
  }, [session.idToken])

  const clearTyping = useCallback((userId: string) => {
    const timer = typingTimers.current.get(userId)
    if (timer) clearTimeout(timer)
    typingTimers.current.delete(userId)
    setTyping((list) => list.filter((t) => t.userId !== userId))
  }, [])

  // Événements serveur.
  useEffect(() => {
    return chatClient.onEvent((event: ServerEvent) => {
      switch (event.type) {
        case 'roomHistory':
          if (event.roomId !== roomRef.current) return
          // Après une reconnexion, un message encore en attente n'a pas été reçu par le back.
          setMessages((current) => [
            ...event.messages,
            ...current
              .filter((m) => m.pending && !event.messages.some((h) => h.clientMsgId === m.clientMsgId))
              .map((m) => ({ ...m, pending: false, failed: true })),
          ])
          setHistoryLoaded(true)
          break
        case 'message': {
          const msg = event.message
          if (msg.roomId !== roomRef.current) return
          clearTyping(msg.userId)
          setMessages((current) => {
            if (current.some((m) => m.messageId === msg.messageId)) return current
            const optimistic = msg.clientMsgId ? current.findIndex((m) => m.clientMsgId === msg.clientMsgId) : -1
            if (optimistic >= 0) {
              const next = current.slice()
              next[optimistic] = msg
              return next
            }
            return [...current, msg]
          })
          break
        }
        case 'presence':
          if (event.roomId === roomRef.current) setMembers(event.members)
          break
        case 'typing': {
          if (event.roomId !== roomRef.current || event.userId === session.user.userId) return
          const { userId, username } = event
          setTyping((list) => (list.some((t) => t.userId === userId) ? list : [...list, { userId, username }]))
          const previous = typingTimers.current.get(userId)
          if (previous) clearTimeout(previous)
          typingTimers.current.set(
            userId,
            setTimeout(() => clearTyping(userId), TYPING_DISPLAY_MS),
          )
          break
        }
        case 'error':
          setError(event.message)
          break
      }
    })
  }, [clearTyping, session.user.userId])

  // Changement de salon : on vide l'état pendant le rendu (pas de rendu intermédiaire avec l'ancien salon).
  const [shownRoom, setShownRoom] = useState(roomId)
  if (shownRoom !== roomId) {
    setShownRoom(roomId)
    setMessages([])
    setMembers([])
    setTyping([])
    setHistoryLoaded(false)
    setError(null)
  }

  // … puis on rejoint le salon (le ChatClient le refera seul après chaque reconnexion).
  useEffect(() => {
    roomRef.current = roomId
    typingTimers.current.forEach((t) => clearTimeout(t))
    typingTimers.current.clear()
    chatClient.joinRoom(roomId)
  }, [roomId])

  const sendMessage = useCallback(
    (content: string, attachment?: Attachment) => {
      const clientMsgId = chatClient.sendMessage(roomId, content, attachment)
      const optimistic: DisplayMessage = {
        roomId,
        messageId: `pending-${clientMsgId}`,
        clientMsgId,
        sentAt: new Date().toISOString(),
        userId: session.user.userId,
        username: session.user.username,
        content: content.trim(),
        attachment,
        pending: true,
      }
      setMessages((current) => [...current, optimistic])
    },
    [roomId, session.user],
  )

  const notifyTyping = useCallback(() => {
    if (!isMock) return // pas de route `typing` côté AWS (bonus non réalisé)
    const now = Date.now()
    if (now - lastTypingSent.current < TYPING_THROTTLE_MS) return
    lastTypingSent.current = now
    chatClient.sendTyping(roomId)
  }, [roomId])

  return {
    status,
    messages,
    historyLoaded,
    members,
    typing,
    error,
    dismissError: () => setError(null),
    sendMessage,
    notifyTyping,
    simulateDrop: () => chatClient.simulateDrop(),
  }
}
