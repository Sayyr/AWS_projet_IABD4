import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Composer } from '../components/chat/Composer'
import { ConnectionBadge } from '../components/chat/ConnectionBadge'
import { MembersPanel } from '../components/chat/MembersPanel'
import { MessageList } from '../components/chat/MessageList'
import { RoomList } from '../components/chat/RoomList'
import { TypingIndicator } from '../components/chat/TypingIndicator'
import { AlertIcon, CloseIcon, PlugIcon, UsersIcon } from '../components/Icons'
import { isMock } from '../config'
import { useAuth } from '../context/AuthContext'
import { useChat } from '../hooks/useChat'
import { DEFAULT_ROOM_ID, findRoom } from '../services/rooms'
import type { Room, Session } from '../types/domain'

export function ChatPage() {
  const { session } = useAuth()
  const { roomId } = useParams()
  const room = findRoom(roomId)

  if (!session) return null
  if (!room) return <Navigate to={`/chat/${DEFAULT_ROOM_ID}`} replace />
  return <ChatView session={session} room={room} />
}

function ChatView({ session, room }: { session: Session; room: Room }) {
  const chat = useChat(session, room.id)
  const [showMembers, setShowMembers] = useState(true)
  const ready = chat.status === 'open' && chat.historyLoaded

  return (
    <div className={`chat-layout ${showMembers ? 'with-members' : ''}`}>
      <RoomList session={session} />

      <section className="chat-main">
        <header className="chat-header">
          <div className="chat-title">
            <span className="chat-title-icon" aria-hidden="true">
              {room.icon}
            </span>
            <div>
              <h1>
                <span className="room-hash">#</span>
                {room.name}
              </h1>
              <p className="muted">{room.description}</p>
            </div>
          </div>
          <div className="chat-actions">
            <ConnectionBadge status={chat.status} />
            {isMock && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={chat.simulateDrop}
                disabled={chat.status !== 'open'}
                title="Coupe le WebSocket pour montrer la reconnexion automatique"
              >
                <PlugIcon size={16} />
                Simuler une coupure
              </button>
            )}
            <button
              className={`icon-btn ${showMembers ? 'is-active' : ''}`}
              onClick={() => setShowMembers((v) => !v)}
              title={showMembers ? 'Masquer les membres' : 'Afficher les membres'}
              aria-pressed={showMembers}
            >
              <UsersIcon />
            </button>
          </div>
        </header>

        {chat.status === 'reconnecting' && (
          <div className="chat-banner">
            <span className="spinner" /> Connexion perdue, reconnexion en cours… Vous rejoindrez #{room.name}{' '}
            automatiquement.
          </div>
        )}
        {chat.error && (
          <div className="chat-banner chat-banner-error">
            <AlertIcon size={16} /> {chat.error}
            <button className="icon-btn" onClick={chat.dismissError} title="Fermer">
              <CloseIcon size={16} />
            </button>
          </div>
        )}

        <MessageList
          key={room.id}
          room={room}
          messages={chat.messages}
          loaded={chat.historyLoaded}
          currentUserId={session.user.userId}
        />
        <TypingIndicator users={chat.typing} />
        <Composer roomName={room.name} disabled={!ready} onSend={chat.sendMessage} onTyping={chat.notifyTyping} />
      </section>

      {showMembers && <MembersPanel members={chat.members} currentUserId={session.user.userId} />}
    </div>
  )
}
