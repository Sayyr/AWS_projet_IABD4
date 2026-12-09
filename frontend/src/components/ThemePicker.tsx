import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../context/ThemeContext'
import { THEMES } from '../context/themes'
import { PaletteIcon } from './Icons'

/** Bouton palette + menu des thèmes. `placement` positionne le menu. */
export function ThemePicker({ placement = 'right' }: { placement?: 'right' | 'below' }) {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="theme-picker" ref={ref}>
      <button
        className="icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Changer de thème"
      >
        <PaletteIcon />
      </button>
      {open && (
        <div className={`theme-menu theme-menu-${placement}`} role="menu">
          <div className="theme-menu-title">Thème</div>
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="menuitemradio"
              aria-checked={theme === t.id}
              className={`theme-option ${theme === t.id ? 'is-active' : ''}`}
              onClick={() => {
                setTheme(t.id)
                setOpen(false)
              }}
            >
              <span className="theme-swatch" style={{ background: t.swatch[0] }}>
                <span style={{ background: t.swatch[1] }} />
              </span>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
