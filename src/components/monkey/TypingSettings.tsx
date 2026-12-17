import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { useTyperoTheme } from '@/context/ThemeContext'
import { getLanguageMeta } from '@/lib/monkeytypeData'
import {
  categories, defaultPreferences, fieldKeys, fields, fuzzyMatch, isCommandPaletteShortcut,
  restartChord, restartShortcut, settingKeys, settings, testOptions,
  updatePreference, type FieldKey, type SettingKey, type TypingPreferences,
} from '@/lib/typingPreferences'

type PreferencesProps = {
  open: boolean
  setOpen: (open: boolean) => void
  value: TypingPreferences
  onChange: (value: TypingPreferences) => void
  focusAfter: () => HTMLElement | null
}

const categoryOptions = ['All', ...categories].map(value => ({value, label: value}))

function optionLabel(key: FieldKey, value: string) {
  if (key === 'language') return getLanguageMeta(value).label
  if (key === 'restart') {
    if (value === 'tab + enter') return 'Tab + Enter'
    if (value === 'esc') return 'Esc'
  }
  if (key === 'caretStyle' && value === 'default') return 'Line'
  if (key === 'paceCaret' && value === 'pb') return 'Personal best'
  if (key === 'paceCaret' && value === 'avg') return 'Average'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function ShortcutRecorder({onRecord, value}: {onRecord: (key: string) => void; value: string}) {
  const [recording, setRecording] = useState(false)
  useEffect(() => {
    if (!recording) return
    const capture = (event: globalThis.KeyboardEvent) => {
      const chord = restartChord(event)
      if (!chord || chord === 'Tab' || chord === 'Enter' || isCommandPaletteShortcut(chord)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (chord !== 'Esc') onRecord(chord)
      setRecording(false)
    }
    window.addEventListener('keydown', capture, true)
    return () => window.removeEventListener('keydown', capture, true)
  }, [recording, onRecord])

  return <div className="type-setting-extra">
    <GlassButton material="tinted" className="glass-neutral" size="sm" aria-pressed={recording} onClick={() => setRecording(!recording)}>
      {recording ? 'Cancel recording' : 'Record custom shortcut'}
    </GlassButton>
    <p role="status">{recording ? 'Press a shortcut such as Ctrl + K. Esc cancels recording.' :
      value ? `Press ${value} to restart.` : 'Record a shortcut to use for restart.'}</p>
  </div>
}

function ResetControls({reset}: {reset: () => void}) {
  const [confirm, setConfirm] = useState(false)
  if (!confirm) return <GlassButton material="tinted" className="glass-neutral" onClick={() => setConfirm(true)}>
    Reset All Settings
  </GlassButton>
  return <div className="type-setting-extra">
    <p role="alert">Restore Typero’s default Type settings?</p>
    <GlassButton material="tinted" className="glass-neutral" onClick={() => setConfirm(false)}>Cancel</GlassButton>
    <GlassActionButton material="tinted" className="glass-primary" onAction={() => {reset(); setConfirm(false)}}>
      Reset settings
    </GlassActionButton>
  </div>
}

function formatValue(key: FieldKey, value: TypingPreferences) {
  const field = fields[key]
  const current = value[key]
  if (field.kind === 'toggle') return current ? 'On' : 'Off'
  if (field.kind === 'choice') return optionLabel(key, String(current))
  if (key === 'maxLineWidth' && current === 0) return 'Auto'
  if (key === 'duration' && current === 0) return 'Unlimited'
  if (key === 'readAheadLead') return `${current} ${current === 1 ? 'word' : 'words'}`
  return `${current}${field.unit}`
}

function SettingRow({fieldKey, value, change, onChange}: {
  fieldKey: SettingKey; value: TypingPreferences
  change: (key: FieldKey, input: unknown) => void; onChange: (value: TypingPreferences) => void
}) {
  const {theme} = useTyperoTheme()
  const field = settings[fieldKey]
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const current = value[fieldKey]
  const disabled = (fieldKey === 'minWpmValue' && value.minWpm === 'off') ||
    (fieldKey === 'minAccuracyValue' && value.minAccuracy === 'off') ||
    (fieldKey === 'paceWpm' && value.paceCaret !== 'custom')
  return <div className="type-setting-row">
    {field.kind === 'range' ? <div className="type-setting-range">
      <RangeSlider label={field.label} theme={theme} color={theme === 'dark' ? '#ff375f' : '#18181b'} min={field.min} max={field.max}
        value={Number(current) || field.max} step={1} showValue={false} onChange={v => change(fieldKey, v)} />
      <output>{formatValue(fieldKey, value)}</output>
      {fieldKey === 'maxLineWidth' && <GlassButton className="glass-neutral" material="tinted" size="sm"
        aria-pressed={current === 0} onClick={() => change(fieldKey, current === 0 ? 100 : 0)}>Auto</GlassButton>}
    </div> : field.kind === 'toggle' ? <Switch label={field.label} theme={theme} color={theme === 'dark' ? '#fa243c' : '#18181b'}
      checked={Boolean(current)} onChange={v => change(fieldKey, v)} /> : field.kind === 'number' ?
      <div className="type-setting-number">
        <label htmlFor={id}>{field.label}</label>
        <input id={id} type="number" className="modal-input" min={field.min} max={field.max}
          value={draft ?? Number(current)} disabled={disabled}
          onChange={event => {
            const {value, valueAsNumber} = event.currentTarget
            setDraft(value)
            if (valueAsNumber >= field.min && valueAsNumber <= field.max) change(fieldKey, valueAsNumber)
          }} onBlur={() => {
            if (draft?.trim()) change(fieldKey, Number(draft))
            setDraft(null)
          }} />
        {field.unit && <span>{field.unit.trim()}</span>}
      </div> : <div className="type-setting-choice">
        <p>{field.label}</p>
        <GlassTabs size="sm" className="type-setting-tabs" aria-label={field.label} value={String(current)}
          options={field.options.map(option => ({value: option, label: optionLabel(fieldKey, option)}))}
          highlightClassName="glass-lens-color" onValueChange={v => change(fieldKey, v)} />
      </div>}
    {fieldKey === 'restart' && <>
      {value.restart === 'custom' && <ShortcutRecorder value={value.customShortcut}
        onRecord={customShortcut => onChange({...value, customShortcut})} />}
      {restartShortcut(value) === 'Esc' && <p className="type-setting-hint">Ctrl + Shift + P opens the command palette.</p>}
    </>}
  </div>
}

export function TypingSettings({open, setOpen, value, onChange, focusAfter}: PreferencesProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const search = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const change = (key: FieldKey, input: unknown) => onChange(updatePreference(value, key, input))
  const isSearching = query.trim().length > 0
  const displayed = settingKeys.filter(key => isSearching
    ? fuzzyMatch(query, `${settings[key].label} ${settings[key].category} ${formatValue(key, value)}`)
    : category === 'All' || settings[key].category === category)
  const showReset = isSearching ? fuzzyMatch(query, 'Reset all settings defaults') : category === 'All' || category === 'Reset'

  useEffect(() => {
    if (open) {
      setQuery('')
      setCategory('All')
    }
  }, [open])

  return <GlassDialog open={open} onOpenChange={setOpen}>
    <GlassDialogContent className="typero-modal type-settings-modal" data-typero-overlay=""
      initialFocus={() => search.current} finalFocus={focusAfter}>
      <header className="type-settings-head">
        <div className="typero-modal-heading">
          <GlassDialogTitle>Typing Settings</GlassDialogTitle>
          <GlassDialogClose>Close</GlassDialogClose>
        </div>
        <input ref={search} className="modal-input" type="search" aria-label="Search settings"
          placeholder="Search settings…" value={query} onChange={event => {
            setQuery(event.target.value)
            if (scroller.current) scroller.current.scrollTop = 0
          }} />
        <GlassTabs size="sm" className="type-category-tabs" aria-label="Settings categories"
          value={isSearching ? 'All' : category} options={categoryOptions} highlightClassName="glass-lens-color"
          onValueChange={v => {
            setQuery('')
            setCategory(v)
            if (scroller.current) scroller.current.scrollTop = 0
          }} />
      </header>
      <div className="type-settings-scroll" ref={scroller}>
        {categories.filter(group => group !== 'Reset').map(group => {
          const rows = displayed.filter(key => settings[key].category === group)
          if (!rows.length) return null
          return <section key={group} className="type-settings-group">
            <h3>{group}</h3>
            <div className="type-settings-grid">
              {rows.map(key => <SettingRow key={key} fieldKey={key} value={value} change={change} onChange={onChange} />)}
            </div>
          </section>
        })}
        {showReset && <section className="type-settings-group">
          <h3>Reset</h3>
          <ResetControls reset={() => onChange({...defaultPreferences})} />
        </section>}
        {!showReset && !displayed.length && <p className="muted" role="status">No matching settings.</p>}
      </div>
    </GlassDialogContent>
  </GlassDialog>
}

type Command = {id: string; label: string; detail?: string; alias?: string; run: () => void}
type Screen = FieldKey | 'reset' | 'record' | null
const commandAliases: Partial<Record<FieldKey, string>> = {
  duration: 'time', wordCount: 'words', keymapMode: 'keyboard', fontSize: 'font size',
}

export function TypeCommandPalette({open, setOpen, value, onChange, focusAfter, openSettings, restartTest, editText}:
  PreferencesProps & {openSettings: () => void; restartTest: () => void; editText: () => void}) {
  const [query, setQuery] = useState('')
  const [screen, setScreen] = useState<Screen>(null)
  const [index, setIndex] = useState(0)
  const [raw, setRaw] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const listId = useId()
  const searchId = useId()
  const formId = useId()
  const field = screen && screen !== 'reset' && screen !== 'record' ? fields[screen] : null
  const close = () => setOpen(false)
  function apply(key: FieldKey, input: unknown) {
    let updated = updatePreference(value, key, input)
    if (key === 'language' && !['time', 'words'].includes(updated.mode)) updated = {...updated, mode: 'words'}
    if (key === 'duration') updated = {...updated, mode: 'time'}
    if (key === 'wordCount') updated = {...updated, mode: 'words'}
    if (key === 'quoteGroup') updated = {...updated, mode: 'quote'}
    if (key === 'minWpmValue') updated = {...updated, minWpm: 'custom'}
    if (key === 'minAccuracyValue') updated = {...updated, minAccuracy: 'custom'}
    if (key === 'paceWpm') updated = {...updated, paceCaret: 'custom'}
    onChange(updated)
    close()
  }
  function drill(key: Screen) {
    setScreen(key)
    setQuery('')
    setIndex(0)
    if (key && key !== 'reset' && key !== 'record') {
      setRaw(String(value[key]))
      requestAnimationFrame(() => (search.current ?? document.getElementById(formId))?.focus())
    } else if (!key) requestAnimationFrame(() => search.current?.focus())
  }

  const commands: Command[] = field?.kind === 'choice' && screen && screen !== 'record' && screen !== 'reset'
    ? field.options.map(option => ({
      id: option, label: optionLabel(screen, option), detail: value[screen] === option ? 'Current' : undefined,
      run: () => screen === 'restart' && option === 'custom' ? drill('record') : apply(screen, option),
    }))
    : [
      {id: 'open-settings', label: 'Typing settings', run: () => { close(); openSettings() }},
      {id: 'restart-test', label: 'Restart test', run: () => { close(); restartTest() }},
      ...fieldKeys.map(key => ({
        id: key, label: fields[key].label, detail: formatValue(key, value),
        alias: commandAliases[key],
        run: () => fields[key].kind === 'toggle' ? apply(key, !value[key]) : drill(key),
      })),
      {id: 'custom-text', label: 'Edit custom text', run: () => { close(); editText() }},
      ...(query.trim().length >= 3 ? testOptions.language.options.map(id => ({
        id, label: optionLabel('language', id), detail: 'Word list', run: () => apply('language', id),
      })) : []),
      {id: 'reset', label: 'Reset all settings', run: () => drill('reset')},
    ]
  const term = query.trim().toLowerCase()
  function rank(command: Command) {
    const label = command.label.toLowerCase()
    if (label === term || command.alias === term) return 0
    if (label.includes(term)) return 1
    return fuzzyMatch(term, label) || command.alias && fuzzyMatch(term, command.alias) ? 2 : 3
  }
  const filtered = commands.filter(command => fuzzyMatch(query, `${command.label} ${command.detail ?? ''} ${command.alias ?? ''}`))
    .sort((a, b) => rank(a) - rank(b))
  const selected = Math.min(Math.max(0, filtered.length - 1), index)
  const editingNumber = field?.kind === 'number' || field?.kind === 'range'
  const showList = !editingNumber && screen !== 'reset' && screen !== 'record'

  useEffect(() => {
    if (open) {
      setQuery('')
      setScreen(null)
      setIndex(0)
      const frame = requestAnimationFrame(() => search.current?.focus())
      return () => cancelAnimationFrame(frame)
    }
  }, [open])

  useEffect(() => {
    if (open && showList) document.getElementById(`${listId}-${selected}`)?.scrollIntoView({block: 'nearest'})
  }, [open, showList, selected, listId])

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setIndex(Math.max(0, Math.min(filtered.length - 1, selected + (event.key === 'ArrowDown' ? 1 : -1))))
    } else if (event.key === 'Enter' && filtered[selected]) {
      event.preventDefault()
      filtered[selected].run()
    } else if (event.key === 'Backspace' && screen && !query) {
      event.preventDefault()
      drill(null)
    }
  }

  return <GlassDialog open={open} onOpenChange={setOpen}>
    <GlassDialogContent className="typero-modal type-command-modal" data-typero-overlay=""
      initialFocus={() => search.current} finalFocus={focusAfter}>
      <GlassDialogTitle className="sr-only">Command palette</GlassDialogTitle>
      {screen && <div className="type-command-crumb">
        <GlassButton material="tinted" className="glass-neutral" size="sm" onClick={() => drill(null)}>← All commands</GlassButton>
        <strong>{field?.label ?? (screen === 'record' ? 'Quick restart shortcut' : 'Reset all settings')}</strong>
      </div>}
      {showList && <>
        <input ref={search} id={searchId} className="modal-input" type="search" role="combobox"
          aria-label="Search commands" aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={filtered.length ? `${listId}-${selected}` : undefined} placeholder="Search…"
          value={query} onChange={event => {setQuery(event.target.value); setIndex(0)}} onKeyDown={navigate} />
        <ul id={listId} className="type-command-list" role="listbox" aria-labelledby={searchId}>
          {filtered.map((command, n) => <li key={command.id} id={`${listId}-${n}`} role="option" aria-selected={n === selected}
            onMouseDown={event => event.preventDefault()} onClick={command.run}>
            <span>{command.label}</span>{command.detail && <small>{command.detail}</small>}
          </li>)}
        </ul>
        {!filtered.length && <p className="muted" role="status">No matching commands.</p>}
        <div className="type-command-keys"><kbd>↑</kbd> <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Select <kbd>Esc</kbd> Close</div>
      </>}
      {editingNumber && field && screen && screen !== 'reset' && screen !== 'record' &&
        <form className="type-setting-number" onSubmit={event => {
          event.preventDefault()
          if (raw.trim() !== '') apply(screen, Number(raw))
        }}>
          <label htmlFor={formId}>{field.label}</label>
          <input id={formId} type="number" className="modal-input" min={screen === 'maxLineWidth' ? 0 : field.min}
            max={field.max} required value={raw} onChange={event => setRaw(event.target.value)} />
          <GlassButton type="submit" material="tinted" className="glass-primary">Apply</GlassButton>
        </form>}
      {screen === 'reset' && <ResetControls reset={() => {onChange({...defaultPreferences}); close()}} />}
      {screen === 'record' && <ShortcutRecorder value={value.customShortcut} onRecord={customShortcut => {
        onChange({...value, restart: 'custom', customShortcut})
        close()
      }} />}
    </GlassDialogContent>
  </GlassDialog>
}
