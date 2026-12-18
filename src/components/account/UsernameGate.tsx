import { useEffect, useState, type FormEvent } from 'react'
import { GlassActionButton, GlassBadge, GlassButton } from '@/components/liquid-glass'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { Brand } from '@/components/layout/AppShell'
import { useTyperoTheme } from '@/context/ThemeContext'
import { BANNED_RESET_MESSAGE, canUseUsername, readModerationState } from '@/lib/antiCheat'
import { readName, welcomeDestination } from '@/lib/runtime'

const demoCode = 'def next_key(queue):\n    for key in queue:\n        yield key'

function TypingPreview() {
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setPosition(n => {
      if (n < demoCode.length) return n + 1
      return n
    }), 60)
    return () => window.clearInterval(timer)
  }, [playing])
  useEffect(() => {
    if (position === demoCode.length) setPlaying(false)
  }, [position])
  return <div className="welcome-preview">
    <GlassCard className="welcome-glass" material="clear">
      <div className="preview-header"><strong>Type Practice</strong><GlassBadge className="status-glass preview-glass-badge" speed={0}>Python</GlassBadge></div>
      <div className="preview-editor"><span>practice.py</span>
        <pre aria-label="Code preview"><code><span className="preview-typed">{demoCode.slice(0, position)}</span>{position < demoCode.length && <mark>{demoCode[position]}</mark>}{demoCode.slice(position + 1)}</code></pre>
      </div>
      <div className="preview-keyboard" aria-hidden="true">
        {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map(row => <div key={row}>{Array.from(row, key => <kbd className={demoCode[position]?.toUpperCase() === key ? 'preview-current-key' : ''} key={key}>{key}</kbd>)}</div>)}
      </div>
      <GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => {
        if (playing) setPlaying(false)
        else { if (position === demoCode.length) setPosition(0); setPlaying(true) }
      }}>{playing ? 'Pause demo' : position === demoCode.length ? 'Replay demo' : 'Play demo'}</GlassButton>
    </GlassCard>
  </div>
}

export function UsernameGate() {
  const saved = readName()
  const editing = new URLSearchParams(location.search).get('edit') === '1' && Boolean(saved)
  const moderation = readModerationState()
  const [value, setValue] = useState(editing ? saved : '')
  const [error, setError] = useState(moderation.banned && editing ? BANNED_RESET_MESSAGE : '')
  const {theme, setTheme} = useTyperoTheme()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = value.trim().replace(/^@+/, '')
    const check = canUseUsername(name)
    if (!check.ok) {
      setError(check.error ?? 'Enter 2–24 letters, numbers, dots, underscores or hyphens.')
      document.getElementById('username-input')?.focus()
      return
    }
    try {
      const prevProfile = window.TyperoProgress?.read<{ joinedAt?: number }>('typero.profile.v1', {}) ?? {}
      localStorage.setItem('typero.username', name)
      localStorage.setItem('typero.profile.v1', JSON.stringify({
        name,
        joinedAt: prevProfile.joinedAt ?? Date.now(),
        updatedAt: Date.now(),
      }))
      location.replace(welcomeDestination())
    } catch { setError('Allow browser storage to save your username.') }
  }
  return <main className="welcome-layout">
    <div className="welcome-content">
      <div className="welcome-top"><Brand /><GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Aveno' : 'Obsidian'}</GlassButton></div>
      <div className="welcome-intro">
        <h1>{editing ? 'Change your username.' : 'Welcome to Typero.'}</h1>
        <p>{editing ? 'Update the name shown on your profile and race results.' : 'Practice with real code, build touch-typing habits, and race your friends.'}</p>
        <form id="login-view" noValidate onSubmit={submit}>
          <label htmlFor="username-input">Username</label>
          <div className="username-field" data-invalid={Boolean(error) || undefined}>
            <span className="username-at" aria-hidden="true">@</span>
            <input
              id="username-input"
              name="username"
              type="text"
              className="username-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={24}
              value={value}
              onChange={event => {
                const cleaned = event.target.value.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24)
                setValue(cleaned)
                setError('')
              }}
              placeholder="your_handle"
              required
              aria-describedby="status-line"
              aria-invalid={Boolean(error)}
            />
          </div>
          <p id="status-line" role="status" className={error ? 'field-error' : 'muted'}>{error || 'Use 2–24 letters, numbers, dots, underscores or hyphens.'}</p>
          <div className="inline-actions">
            <GlassActionButton material="tinted" className="glass-primary" size="lg" type="submit" onAction={() => {}} resetAfter={300} id="submit-user">
              {editing ? 'Save username' : 'Enter Typero'}
            </GlassActionButton>
            {editing && (
              <GlassButton material="tinted" className="glass-neutral" size="lg" type="button" onClick={() => location.assign(welcomeDestination())}>
                Cancel
              </GlassButton>
            )}
          </div>
        </form>
      </div>
    </div>
    <TypingPreview />
  </main>
}
