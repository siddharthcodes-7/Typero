import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { CloudSyncModal } from '@/components/account/CloudSyncModal'
import { GarageModal } from '@/components/race/GarageModal'
import { useAuth } from '@/context/AuthContext'
import { useTyperoTheme } from '@/context/ThemeContext'
import { useDomValue, useSaveRevision } from '@/lib/controls'
import { hrefs, readName, welcomeURL, type Route } from '@/lib/runtime'

const navigation = [
  ['type', 'Type'],
  ['practice', 'Type Practice'],
  ['learn', 'Learn'],
  ['race', 'Race'],
  ['progress', 'Progress'],
] as const
const themeOptions = [{ value: 'dark', label: 'Obsidian' }, { value: 'light', label: 'Aveno' }] as const
const profileKeys = ['typero.progress.v1', 'typero.username', 'typero.profile.v1', 'typero.moderation.v1', 'typero.blocklist.v1']

export function Brand() {
  return <a href="/" className="wordmark" aria-label="Typero home">typero</a>
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { theme, setTheme } = useTyperoTheme()
  const { user, profile } = useAuth()
  const [menu, setMenu] = useState(false)
  const [modal, setModal] = useState<'garage' | 'account' | null>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  const racePhase = useDomValue('body', 'data-race-phase', 'idle')
  useSaveRevision(profileKeys)

  const editURL = welcomeURL(route, true)
  const handle = profile?.username || readName()
  const avatarUrl = profile?.avatar_url || (user?.user_metadata?.avatar_url as string | undefined) || (user?.user_metadata?.picture as string | undefined) || ''
  const inActiveRace = route === 'race' && Boolean(racePhase) && racePhase !== 'idle'
  const navRoute = route === 'ngram' ? 'learn' : route
  const activeLabel = route === 'ngram' ? 'Ngram Type' : navigation.find(([key]) => route === key)?.[1]

  useEffect(() => {
    const query = matchMedia('(min-width: 860px)')
    const resize = () => { if (query.matches) setMenu(false) }
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])

  function open(next: 'garage' | 'account') {
    previous.current = document.activeElement as HTMLElement | null
    setMenu(false)
    setModal(next)
  }

  function dismiss(isOpen: boolean) {
    if (isOpen) return
    setModal(null)
    requestAnimationFrame(() => previous.current?.focus())
  }

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu) {
        setMenu(false)
        toggleRef.current?.focus()
      }
    }
    const openGarage = () => open('garage')
    window.addEventListener('keydown', handleKey)
    window.addEventListener('typero:garage', openGarage)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('typero:garage', openGarage)
    }
  }, [menu])

  return <div className="typero-shell" data-menu={menu} data-race-active={inActiveRace || undefined}>
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <Brand />
          <nav aria-label="Workspace" className="topbar-nav">
            {navigation.map(([key, label]) => (
              <a key={key} href={hrefs[key]} aria-current={navRoute === key ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
          {activeLabel && <span className="topbar-crumb">{activeLabel}</span>}
        </div>
        <div className="topbar-right">
          <GlassButton size="sm" material="tinted" className="glass-neutral topbar-hide-sm" onClick={() => open('garage')}>
            Garage
          </GlassButton>
          <GlassTabs className="theme-tabs topbar-hide-sm" aria-label="Appearance" size="sm" options={themeOptions}
            value={theme} onValueChange={setTheme} highlightClassName="glass-lens-color" />
          <a id="typeroUserBadge" className="topbar-user topbar-hide-sm" href={hrefs.profile}
            aria-current={route === 'profile' ? 'page' : undefined}
            aria-label={'Profile for @' + handle} title="Open Profile & Analytics">
            {user && (
              avatarUrl
                ? <img src={avatarUrl} alt="" className="topbar-avatar" referrerPolicy="no-referrer" />
                : <span className="topbar-avatar-fallback" aria-hidden="true">{handle.slice(0, 2).toUpperCase()}</span>
            )}
            <span>@{handle}</span>
          </a>
          <GlassButton size="sm" material="tinted" className="glass-neutral topbar-hide-sm" onClick={() => open('account')}>
            Account
          </GlassButton>
          <button ref={toggleRef} type="button" className="rail-trigger topbar-menu-btn" aria-label="Toggle navigation"
            aria-expanded={menu} aria-controls="mobile-nav-drawer" onClick={() => setMenu(open => !open)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
      {menu && (
        <div id="mobile-nav-drawer" className="mobile-drawer">
          <nav aria-label="Mobile workspace" className="mobile-drawer-links">
            {navigation.map(([key, label]) => (
              <a key={key} href={hrefs[key]} aria-current={navRoute === key ? 'page' : undefined} onClick={() => setMenu(false)}>{label}</a>
            ))}
          </nav>
          <div className="mobile-drawer-tools">
            <GlassTabs className="theme-tabs" aria-label="Mobile appearance" size="sm" options={themeOptions}
              value={theme} onValueChange={setTheme} highlightClassName="glass-lens-color" />
            <div className="inline-actions">
              <GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => open('garage')}>Garage</GlassButton>
              <GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => open('account')}>Account</GlassButton>
              <a className="topbar-user" href={hrefs.profile} aria-current={route === 'profile' ? 'page' : undefined}>
                {user && (
                  avatarUrl
                    ? <img src={avatarUrl} alt="" className="topbar-avatar" referrerPolicy="no-referrer" />
                    : <span className="topbar-avatar-fallback" aria-hidden="true">{handle.slice(0, 2).toUpperCase()}</span>
                )}
                <span>@{handle}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
    <main className="workspace-main">
      <div className="workspace-content">{children}</div>
    </main>
    <GarageModal open={modal === 'garage'} setOpen={dismiss} />
    <CloudSyncModal open={modal === 'account'} setOpen={dismiss} editURL={editURL} />
  </div>
}
