import { useEffect, useState, type FormEvent } from 'react'
import { GlassActionButton, GlassBadge, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { AmbientBackdrop, BentoPanel, PageTitle } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { useTyperoTheme } from '@/context/ThemeContext'
import { click, useDomValue } from '@/lib/controls'

const modes = [{ value: 'words', label: 'Words' }, { value: 'code', label: 'Code' }]
const languages = ['Python', 'JavaScript', 'C++', 'Java'].map(value => ({ value, label: value }))
const boardTabs = [
  { value: 'latest', label: 'Latest scores' },
  { value: 'mine', label: 'My scores' },
  { value: 'best', label: 'Hall of fame' },
  { value: 'global', label: 'Global' },
]
const periods = [{ value: 'day', label: 'Daily' }, { value: 'all', label: 'All-time' }]

const lane = `<li class="race-lane"><header class="lane-head">
  <div class="lane-driver"><span class="lane-no" aria-hidden="true"></span><span class="lane-name"></span><span class="lane-kind"></span></div>
  <div class="lane-score"><span class="lane-place"></span><span class="lane-speed">0 WPM</span></div></header>
  <div class="lane-run" aria-hidden="true"><div class="lane-motion"><div class="lane-car"></div></div></div></li>`

function JoinTrack({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState(false)
  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim().toUpperCase()
    if (!/^[A-Z]{4}$/.test(value)) { setError(true); return }
    const field = document.querySelector<HTMLInputElement>('#race-room')!
    field.value = value
    document.querySelector<HTMLFormElement>('#race-join')?.requestSubmit()
    setOpen(false)
    setCode('')
    setError(false)
  }
  return <GlassModal open={open} setOpen={setOpen} title="Join a private track">
    <form className="join-form" onSubmit={join} noValidate>
      <label htmlFor="join-code">Room code</label>
      <GlassInput id="join-code" className="w-full" inputClassName="room-code" value={code}
        placeholder="ABCD" autoCapitalize="characters" autoComplete="off" spellCheck={false}
        aria-invalid={error} maxLength={4} onChange={event => { setCode(event.target.value); setError(false) }} />
      {error && <p role="alert" className="field-error">Enter a four-letter room code.</p>}
      <GlassButton type="submit" material="tinted" className="glass-primary">Join Room</GlassButton>
    </form>
  </GlassModal>
}

function ScoreBoards() {
  const [tab, setTab] = useState('latest')
  const [period, setPeriod] = useState('day')
  const isGlobal = tab === 'global'

  function selectTab(next: string) {
    setTab(next)
    if (next !== 'global') click('[data-race-scores="' + next + '"]')
  }

  return <BentoPanel className="race-board" aria-labelledby="scores-title">
    <header className="race-board-head">
      <div className="race-board-title">
        <h2 id="scores-title">Leaderboards</h2>
        <span className="race-best-pill font-mono-tabular">Best <strong id="race-best">0</strong> WPM</span>
      </div>
      <GlassTabs options={boardTabs} value={tab} aria-label="Leaderboard view" highlightClassName="glass-lens-color"
        onValueChange={selectTab} />
      <div hidden>
        {['latest', 'mine', 'best'].map(view => <button key={view} data-race-scores={view}>{view}</button>)}
        <button id="cloud-rank-day">Daily</button><button id="cloud-rank-all">All-time</button>
      </div>
    </header>
    <div hidden={isGlobal} className="race-table-scroll">
      <table className="race-scores">
        <thead><tr>{['#', 'Player', 'WPM', 'Accuracy', 'When'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody id="race-scores" />
      </table>
    </div>
    <div hidden={!isGlobal} id="global-leaderboard" className="cloud-board-inline">
      <div className="cloud-board-toolbar">
        <GlassTabs options={periods} size="sm" value={period} aria-label="Global ranking period"
          highlightClassName="glass-lens-color" onValueChange={v => { setPeriod(v); click('#cloud-rank-' + v) }} />
        <p id="cloud-board-status" role="status" />
      </div>
      <ol id="cloud-board-scores" />
    </div>
  </BentoPanel>
}

export function RaceArena({ ready }: { ready: boolean }) {
  const { theme } = useTyperoTheme()
  const phase = useDomValue('body', 'data-race-phase', 'idle') || 'idle'
  const lethal = useDomValue('body', 'data-lethal', 'false') === 'true'
  const wordMode = useDomValue('[data-race-mode="words"]', 'aria-pressed', 'true') !== 'false'
  const privateState = useDomValue('#private-status', undefined, 'Open lobby')
  const progressText = useDomValue('#race-progress', undefined, '0%')
  const hasRoom = privateState !== 'Open lobby' && Boolean(privateState)
  const raceResult = useDomValue('#race-result')
  const [selectedLang, setSelectedLang] = useState('Python')
  const [joining, setJoining] = useState(false)
  const [eliminated, setEliminated] = useState(false)

  const inTrackView = ready && phase !== 'idle'
  const locked = !ready || (phase !== 'idle' && phase !== 'finished')
  const showTypeHere = phase === 'racing' && progressText === '0%'

  useEffect(() => { if (locked) setJoining(false) }, [locked])
  useEffect(() => {
    if (phase === 'finished' && /crashed/i.test(raceResult)) setEliminated(true)
    else if (phase !== 'finished') setEliminated(false)
  }, [phase, raceResult])
  useEffect(() => {
    const select = document.getElementById('race-language') as HTMLSelectElement | null
    if (!select) return
    const sync = () => setSelectedLang(select.value || 'Python')
    select.addEventListener('change', sync)
    sync()
    return () => select.removeEventListener('change', sync)
  }, [])

  function pickLanguage(nextLang: string) {
    setSelectedLang(nextLang)
    const select = document.getElementById('race-language') as HTMLSelectElement | null
    if (select && select.value !== nextLang) {
      select.value = nextLang
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }

  function start() {
    click('#race-new')
    return new Promise<void>(resolve => {
      const observer = new MutationObserver(done)
      function done() {
        if (['search', 'loading'].includes(document.body.dataset.racePhase || '')) return
        observer.disconnect()
        resolve()
      }
      observer.observe(document.body, { attributes: true, attributeFilter: ['data-race-phase'] })
      done()
    })
  }

  return <section className="race-main" data-view={inTrackView ? 'track' : 'setup'}>
    {/* Phase 1: Simple Setup Lobby */}
    <div className="race-lobby-wrap" hidden={inTrackView}>
      <PageTitle title="Race VS" description="Words or code against peers or calibrated bots." />
      <BentoPanel className="race-setup">
        <AmbientBackdrop>
          <div className="setup-row">
            <div className="setup-mode-block">
              <span className="setup-field-label">Mode</span>
              <GlassTabs options={modes} size="lg" value={wordMode ? 'words' : 'code'} aria-label="Passage type"
                highlightClassName="glass-lens-color" onValueChange={v => { if (!locked) click('[data-race-mode="' + v + '"]') }} />
            </div>
            <div className="setup-lang-reveal" data-open={!wordMode}>
              <span className="setup-field-label">Language</span>
              <GlassTabs options={languages} size="md" value={selectedLang} aria-label="Code language"
                highlightClassName="glass-lens-color" onValueChange={v => { if (!locked) pickLanguage(v) }} />
            </div>
          </div>

          <div className="setup-row setup-row--action">
            <div className="inline-actions lethal-control">
              <Switch label="Lethal mode" description="One mistake ends your race" theme={theme}
                color={theme === 'dark' ? '#ff5c38' : '#c72d4e'} checked={lethal} disabled={locked}
                onChange={() => click('#raceLethalToggle')} />
              {lethal && <GlassBadge className="status-glass lethal-glass" dotColor={theme === 'dark' ? '#ff5c38' : '#f04464'} speed={0}>LETHAL</GlassBadge>}
            </div>
            <GlassActionButton size="lg" material="tinted" className="glass-primary race-start-cta"
              disabled={locked} pendingLabel="Finding race…" successLabel="GO" resetAfter={700} onAction={start}>
              {phase === 'finished' ? 'Start New Race' : 'Start Race'}
            </GlassActionButton>
          </div>

          <div className="setup-secondary">
            <div className="inline-actions">
              <GlassButton size="sm" id="race-private" material="tinted" className="glass-neutral" disabled={locked}>
                Create Private Track
              </GlassButton>
              <GlassButton size="sm" id="race-join-open" material="clear" disabled={locked} aria-haspopup="dialog"
                onClick={() => setJoining(true)}>
                Join Room
              </GlassButton>
              <GlassButton size="sm" material="tinted" className="glass-neutral"
                onClick={() => window.dispatchEvent(new Event('typero:garage'))}>
                Garage &amp; Skins
              </GlassButton>
            </div>
            <div className="private-status-group">
              <p id="private-status" role="status" className="private-status-text">Open lobby</p>
              {hasRoom && <GlassMenu>
                <GlassMenuTrigger>Invite &amp; room</GlassMenuTrigger>
                <GlassMenuContent>
                  <GlassMenuItem onClick={() => click('#race-invite')}>Copy Invite Link</GlassMenuItem>
                  <GlassMenuItem disabled={locked} onClick={() => click('#race-leave-room')}>Leave room</GlassMenuItem>
                </GlassMenuContent>
              </GlassMenu>}
            </div>
          </div>
          <input id="invite-url" type="url" aria-label="Invite link" readOnly hidden />
        </AmbientBackdrop>
      </BentoPanel>
      <ScoreBoards />
    </div>

    {/* Hidden engine hooks kept permanently mounted for files/race-vs.js */}
    <div hidden>
      <select id="race-language" aria-label="Code language engine" defaultValue="Python">
        {['Python', 'JavaScript', 'C++', 'Java'].map(lang => <option key={lang}>{lang}</option>)}
      </select>
      <button id="race-invite">Copy invite</button>
      <button id="race-leave-room">Leave</button>
      <button data-race-mode="words" aria-pressed="true">Words</button>
      <button data-race-mode="code" aria-pressed="false">Code</button>
      <button id="raceLethalToggle" aria-pressed="false"><span id="race-lethal-label">Lethal Mode: Off</span></button>
      <button id="race-new"><span id="race-start-label">Start Race</span></button>
      <form id="race-join"><input id="race-room" pattern="[A-Za-z]{4}" maxLength={4} required /><button type="submit">Join</button></form>
      <dialog id="race-join-dialog"><button id="race-join-close">Close</button></dialog>
    </div>

    {/* Phase 2: Distraction-Free Active Racetrack */}
    <div className="race-track-wrap" hidden={!inTrackView}>
      <BentoPanel className="race-circuit" aria-label="Race and typing area">
        <header className="start-bar">
          <div className="start-bar-left">
            <button type="button" id="race-cancel" className="leave-race-btn">« Leave Race</button>
            <span className="race-mode-pill">{wordMode ? 'Words' : selectedLang}</span>
            <span id="race-lethal-badge" className="race-lethal-badge" hidden>Lethal · 0 mistakes</span>
            {hasRoom && <span className="race-room-chip">{privateState}</span>}
          </div>
          <div className="start-state">
            <div className="start-lights" aria-hidden="true"><i /><i /><i /></div>
            <p id="race-status" role="status">Ready to race</p>
            <time id="race-clock" aria-label="Race time">0:00</time>
          </div>
        </header>

        <ol className="race-track" id="race-track" aria-label="Four race lanes" />
        <template id="race-lane" dangerouslySetInnerHTML={{ __html: lane }} />

        <div className="race-typing">
          <div className="race-typing-head">
            <label htmlFor="race-input" id="race-passage-title">Passage</label>
            <span id="race-help">Choose a mode, then start the race.</span>
          </div>
          <pre id="race-passage" className="race-passage" aria-label="Text to type" />
          <div className="race-input-row">
            <span className="type-here-cue" data-visible={showTypeHere} aria-hidden="true">Type this →</span>
            <textarea id="race-input" rows={1} placeholder="Get ready..." disabled readOnly spellCheck={false}
              autoComplete="off" autoCapitalize="off" autoCorrect="off" aria-describedby="race-help" />
          </div>
        </div>

        <footer className="race-card-footer">
          <dl className="race-telemetry" aria-label="Live race stats">
            <div><dt>WPM</dt><dd id="race-wpm">0</dd></div>
            <div><dt>Accuracy</dt><dd id="race-accuracy">100%</dd></div>
            <div><dt>Progress</dt><dd id="race-progress">0%</dd></div>
            <div><dt>Position</dt><dd id="race-position">—</dd></div>
          </dl>
        </footer>

        <section id="race-podium" className="race-podium" hidden aria-labelledby="race-result">
          <div className="podium-summary">
            <h2 id="race-result" tabIndex={-1} />
            <p id="race-summary" />
          </div>
          <div className="podium-actions">
            <button type="button" className="platform-button podium-primary" id="race-again">
              <span id="race-again-label">Race Again</span> <kbd>Enter</kbd>
            </button>
            <button type="button" className="platform-button" id="race-disable-lethal" hidden>Disable Lethal Mode</button>
            <div id="race-share" />
            <button type="button" className="platform-button" id="race-back-setup">Back to Setup</button>
          </div>
        </section>
      </BentoPanel>
    </div>

    <JoinTrack open={joining} setOpen={setJoining} />
    <GlassModal title="Race ended" open={eliminated} setOpen={setEliminated}>
      <p>{raceResult}</p>
      <div className="inline-actions">
        <GlassButton material="tinted" className="glass-primary" onClick={() => { setEliminated(false); click('#race-again') }}>Race again</GlassButton>
        <GlassButton material="clear" onClick={() => { setEliminated(false); click('#race-back-setup') }}>Back to Setup</GlassButton>
      </div>
    </GlassModal>
  </section>
}
