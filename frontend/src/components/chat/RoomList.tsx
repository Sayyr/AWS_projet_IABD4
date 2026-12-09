import { NavLink } from 'react-router-dom'
import { ROOMS } from '../../services/rooms'
import type { Session } from '../../types/domain'
import { Avatar } from '../Avatar'

export function RoomList({ session }: { session: Session }) {
  return (
    <aside className="rooms" aria-label="Salons">
      <header className="rooms-header">
        <h2>Salons</h2>
        <span className="rooms-count">{ROOMS.length}</span>
      </header>
      <nav className="rooms-list">
        {ROOMS.map((room) => (
          <NavLink key={room.id} to={`/chat/${room.id}`} className="room-item">
            <span className="room-icon" aria-hidden="true">
              {room.icon}
            </span>
            <span className="room-text">
              <span className="room-name">
                <span className="room-hash">#</span>
                {room.name}
              </span>
              <span className="room-desc">{room.description}</span>
            </span>
          </NavLink>
        ))}
      </nav>
      <footer className="rooms-me">
        <Avatar name={session.user.username} size={32} online />
        <div className="rooms-me-text">
          <span className="rooms-me-name">{session.user.username}</span>
          <span className="rooms-me-mail">{session.user.email}</span>
        </div>
      </footer>
    </aside>
  )
}
