import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_THEME, THEMES } from './themes'

const KEY = 'hodhod.theme'

interface ThemeValue {
  theme: string
  setTheme: (id: string) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

function initialTheme(): string {
  const saved = localStorage.getItem(KEY)
  if (saved && THEMES.some((t) => t.id === saved)) return saved
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'clair' : DEFAULT_THEME
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(KEY, theme)
  }, [theme])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme doit être utilisé dans <ThemeProvider>')
  return value
}
