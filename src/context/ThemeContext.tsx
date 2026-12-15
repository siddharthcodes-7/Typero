import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { sweepPage } from '@/components/liquid-glass/glass-sweep'

type Theme = 'dark' | 'light'
export const OBSIDIAN_ACCENT = '#fa243c'
const ThemeContext = createContext<{theme: Theme; setTheme: (theme: Theme) => void}>({
  theme: 'dark', setTheme: () => {},
})

function updateDocument(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#fafaf9')
  window.dispatchEvent(new CustomEvent('typero:theme', { detail: theme }))
}

export function ThemeProvider({ children }: {children: ReactNode}) {
  const [theme, setThemeState] = useState<Theme>(() => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
  useEffect(() => {
    updateDocument(theme)
    try { localStorage.setItem('typero-theme', theme) } catch {}
  }, [theme])

  useEffect(() => {
    function storage(event: StorageEvent) {
      if (event.key === 'typero-theme') setThemeState(event.newValue === 'light' ? 'light' : 'dark')
    }
    window.addEventListener('storage', storage)
    return () => window.removeEventListener('storage', storage)
  }, [])

  function setTheme(next: Theme) {
    if (next === theme) return
    const apply = () => { updateDocument(next); setThemeState(next) }
    const colors = next === 'dark'
      ? ['#000000', '#3d0715', '#c81637', OBSIDIAN_ACCENT]
      : ['#f7ede0', '#d6e7f1', '#fafaf9', '#ffffff']
    if (!sweepPage({
      at: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
      from: 'center', colors, work: Promise.resolve(), change: apply,
    })) apply()
  }
  return <ThemeContext.Provider value={{theme, setTheme}}>{children}</ThemeContext.Provider>
}

export const useTyperoTheme = () => useContext(ThemeContext)
