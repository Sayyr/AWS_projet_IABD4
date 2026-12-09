import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isMock } from '../config'
import { Avatar } from './Avatar'
import { ChartIcon, ChatIcon, LogoutIcon, NodeIcon } from './Icons'
import { LogoMark } from './Logo'
import { ThemePicker } from './ThemePicker'

const NAV = [
  { to: '/chat', label: 'Chat', icon: ChatIcon },
  { to: '/activite', label: 'Activité', icon: ChartIcon },
  { to: '/nodes', label: 'Nodes', icon: NodeIcon },
]

/** Structure des pages connectées : barre de navigation à gauche + contenu. */
export function AppShell() {
  const { session, signOut } = useAuth()

  return (
    <div className="app-shell">
      <nav className="rail" aria-label="Navigation principale">
        <div className="rail-logo" title="Hodhod — Serverless Chat">
          <LogoMark size={38} />
        </div>
        <div className="rail-nav">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className="rail-link" title={label}>
              <Icon size={22} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
        <div className="rail-bottom">
          {isMock && (
            <span className="rail-mock" title="Aucun back-end branché : données simulées">
              MOCK
            </span>
          )}
          <ThemePicker />
          {session && (
            <div className="rail-user" title={`${session.user.username} · ${session.user.email}`}>
              <Avatar name={session.user.username} size={34} online />
            </div>
          )}
          <button className="icon-btn" onClick={() => void signOut()} title="Se déconnecter">
            <LogoutIcon />
          </button>
        </div>
      </nav>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}
