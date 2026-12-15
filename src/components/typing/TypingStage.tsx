import { useEffect, useState } from 'react'
import { GlassBadge, GlassTabs } from '@/components/liquid-glass'
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { AmbientBackdrop, BentoPanel, PageTitle } from '@/components/layout/BentoPanel'
import { OBSIDIAN_ACCENT, useTyperoTheme } from '@/context/ThemeContext'
import { click, useDomValue } from '@/lib/controls'
import { LiveMetricsPanel } from './LiveMetricsPanel'

const languages = ['Python', 'JavaScript', 'C++', 'Java', 'words'].map(value => ({value, label: value === 'words' ? 'Words' : value}))
const modes = [{value: 'time', label: 'Time'}, {value: 'lines', label: 'Lines'}, {value: 'snippet', label: 'Snippet'}, {value: 'weak-keys', label: 'Weak Keys'}]
const difficulties = ['Easy', 'Medium', 'Hard'].map(value => ({value, label: value}))

declare global {
  interface Window {
    TyperoAutoIndent?: boolean
    TyperoKeySound?: (correct: boolean) => void
  }
}

let audio: AudioContext | undefined
function keySound(correct: boolean) {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
  const time = audio.currentTime
  const click = audio.createOscillator()
  const gain = audio.createGain()
  click.type = 'triangle'
  click.frequency.setValueAtTime(correct ? 320 : 190, time)
  click.frequency.exponentialRampToValueAtTime(70, time + .035)
  gain.gain.setValueAtTime(.047, time)
  gain.gain.exponentialRampToValueAtTime(.0001, time + .043)
  click.connect(gain).connect(audio.destination)
  click.start()
  click.stop(time + .045)
}

function useSetting(key: string, initial: boolean) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? initial } catch { return initial }
  })
  return [Boolean(value), (next: boolean) => {
    setValue(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch {}
  }] as const
}

function TestSettings({ mode }: {mode: string}) {
  const {theme} = useTyperoTheme()
  const switchColor = theme === 'dark' ? OBSIDIAN_ACCENT : '#433c33'
  const diff = useDomValue('#diff-group', 'data-active', 'Easy')
  const summary = useDomValue('#test-settings-summary', undefined, 'Easy · 30s')
  const [open, setOpen] = useState(false)
  const [sounds, setSounds] = useSetting('typero.keySounds', false)
  const [indent, setIndent] = useSetting('typero.autoIndent', true)
  useEffect(() => { window.TyperoAutoIndent = indent; window.TyperoKeySound = sounds ? keySound : undefined }, [sounds, indent])
  const isTime = mode === 'time'
  const presets = (isTime ? [15, 30, 60, 120] : [5, 10, 15, 25]).map(value => ({value: String(value), label: isTime ? value + 's' : value}))
  const shown = summary.match(/\d+/)?.[0] ?? ''
  return <GlassPopover open={open} onOpenChange={setOpen}>
    <GlassPopoverTrigger className="test-settings-trigger" id="test-options-button">
      Settings <span className="settings-summary">{summary}</span>
    </GlassPopoverTrigger>
    <GlassPopoverContent data-typero-overlay="" className="test-settings-panel" side="bottom" align="end" over="edge">
      <div className="settings-head"><GlassPopoverTitle>Test settings</GlassPopoverTitle><GlassPopoverClose>Close</GlassPopoverClose></div>
      <div className="settings-group"><p>Difficulty</p>
        <GlassTabs options={difficulties} value={diff} aria-label="Difficulty" highlightClassName="glass-lens-color" onValueChange={v => click('[data-diff="' + v + '"]')} />
      </div>
      {(isTime || mode === 'lines') && <div className="settings-group">
        <p>{isTime ? 'Duration' : 'Line count'}</p>
        <GlassTabs options={[...presets, {value: 'custom', label: 'Custom'}]} value={presets.some(p => p.value === shown) ? shown : 'custom'}
          aria-label={isTime ? 'Duration' : 'Line count'} highlightClassName="glass-lens-color" onValueChange={v => {
            if (v === 'custom') { setOpen(false); requestAnimationFrame(() => click('#mode-sub [data-custom="true"]')) }
            else click('#mode-sub [data-val="' + v + '"]')
          }} />
        {!presets.some(p => p.value === shown) && <button type="button" className="inline-link" onClick={() => {
          setOpen(false); requestAnimationFrame(() => click('#mode-sub [data-custom="true"]'))
        }}>Edit custom value</button>}
      </div>}
      <div className="settings-toggles">
        <Switch label="Mechanical key sounds" checked={sounds} onChange={setSounds} theme={theme} color={switchColor} />
        <Switch label="Auto-indent" checked={indent} onChange={setIndent} theme={theme} color={switchColor} />
      </div>
    </GlassPopoverContent>
  </GlassPopover>
}

export function TypingStage() {
  const {theme} = useTyperoTheme()
  const lang = useDomValue('#lang-group', 'data-active', 'Python')
  const mode = useDomValue('#mode-group', 'data-active', 'time')
  const diff = useDomValue('#diffBadge', undefined, 'Easy')
  const dots = theme === 'dark'
    ? {Hard: '#f7768e', Medium: '#ff9f0a', Easy: '#ff375f'}
    : {Hard: '#e45a67', Medium: '#d48b31', Easy: '#80b667'}
  return <main className="typing-page">
    <PageTitle title="Type Practice" description="Start typing to begin. Press Esc to restart." />
    <AmbientBackdrop className="typing-controls chrome">
      <GlassTabs size="lg" options={languages} value={lang} aria-label="Language" highlightClassName="glass-lens-color" onValueChange={v => click('#lang-group [data-lang="' + v + '"]')} />
      <GlassTabs size="lg" options={modes} value={mode} aria-label="Mode" highlightClassName="glass-lens-color" onValueChange={v => click('#mode-group [data-mode="' + v + '"]')} />
      <TestSettings mode={mode} />
    </AmbientBackdrop>
    <div hidden>
      <div id="lang-group" data-active="Python">{languages.map(({value, label}) => <button className="seg-btn" key={value} data-lang={value}>{label}</button>)}</div>
      <div id="mode-group" data-active="time">{modes.map(({value, label}) => <button className="mode-btn" key={value} data-mode={value}>{label}</button>)}</div>
      <div id="test-options">
        <div id="diff-group" data-active="Easy">{difficulties.map(({value}) => <button className="seg-btn" key={value} data-diff={value}>{value}</button>)}</div>
        <div id="test-length"><span id="test-length-label" /><div id="mode-sub" /></div>
      </div>
      <span id="test-settings-summary" />
    </div>
    <div className="typing-layout">
      <BentoPanel className="editor editor-shell" aria-label="Typing area">
        <div className="editor__in">
          <div className="editor__head">
            <div className="editor-file"><span className="editor-file-icon" aria-hidden="true">{'{ }'}</span><span id="snippetTitle">solution.py</span></div>
            <span id="diffBadge" data-badge="diff" hidden>Easy</span>
            <span className="difficulty-glass" data-level={diff.toLowerCase()}>
              <GlassBadge className="status-glass" speed={0} dotColor={diff === 'Hard' ? dots.Hard : diff === 'Medium' ? dots.Medium : dots.Easy}>{diff}</GlassBadge>
            </span>
          </div>
          <div className="editor__body" id="codeScroll">
            <div className="code" id="code" role="region" tabIndex={0} aria-label="Code to type" />
            <i className="caret" id="caret" aria-hidden="true" />
          </div>
          <div className="results" id="results" hidden />
        </div>
        <footer className="editor-status">
          <span data-status="lang">Python</span><span data-status="diff">Easy</span><span data-status="pos">Ln 1, Col 1</span>
        </footer>
      </BentoPanel>
      <LiveMetricsPanel lines={mode === 'lines'} />
    </div>
    <div id="custom-modal" className="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-card">
        <div className="modal-head"><h2 id="modal-title" className="modal-title">Custom Test Duration</h2><p id="modal-help" className="modal-help">Enter a duration in seconds.</p></div>
        <form id="custom-form" noValidate>
          <input id="custom-input" className="modal-input" type="text" autoComplete="off" spellCheck={false} aria-describedby="modal-help modal-error" />
          <p id="modal-error" className="modal-error" role="alert" hidden />
          <div className="modal-actions"><button id="modal-cancel" className="btn" type="button">Cancel <kbd>Esc</kbd></button><button className="btn btn--primary" type="submit">Apply <kbd>Enter</kbd></button></div>
        </form>
      </div>
    </div>
  </main>
}
