import { useEffect, useState } from 'react'
import { GlassModal } from '@/components/layout/GlassModal'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { useTyperoTheme } from '@/context/ThemeContext'

const PRESETS = ['Tab + Enter', 'Esc', 'Tab', 'Ctrl + R'] as const
const STORAGE_KEY = 'typero.monkey.typingSettings'

export type TypingPreferences = { shortcut: string; fontSize: number; keyboardSize: number }

export function readTypingPreferences(): TypingPreferences {
  const defaults = { shortcut: PRESETS[0], fontSize: 30, keyboardSize: 100 }
  try {
    const saved: Partial<TypingPreferences> | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!saved) return defaults
    const range = (value: number | undefined, min: number, max: number, fallback: number) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback
    return {
      shortcut: typeof saved.shortcut === 'string' && saved.shortcut.length > 0 && saved.shortcut.length <= 60 ? saved.shortcut : defaults.shortcut,
      fontSize: range(saved.fontSize, 20, 48, defaults.fontSize),
      keyboardSize: range(saved.keyboardSize, 70, 130, defaults.keyboardSize),
    }
  } catch {
    return defaults
  }
}

export function saveTypingPreferences(preferences: TypingPreferences) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)) } catch {}
}

export function restartChord(event: KeyboardEvent) {
  const { key, ctrlKey, altKey, shiftKey, metaKey } = event
  if (event.repeat || event.isComposing || ['Alt', 'AltGraph', 'Control', 'Dead', 'Meta', 'Shift', 'Unidentified'].includes(key)) return ''
  if (!(ctrlKey || altKey || metaKey) && (key.length === 1 || key === 'Enter' || key === 'Backspace' || shiftKey && key === 'Tab')) return ''
  const label = key === 'Escape' ? 'Esc' : key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key
  return [ctrlKey && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', metaKey && 'Meta', label].filter(Boolean).join(' + ')
}

export function TypingSettings({ open, setOpen, value, onChange }: {
  open: boolean
  setOpen: (open: boolean) => void
  value: TypingPreferences
  onChange: (value: TypingPreferences) => void
}) {
  const { theme } = useTyperoTheme()
  const [recording, setRecording] = useState(false)

  useEffect(() => {
    if (!open || !recording) return
    function record(event: KeyboardEvent) {
      if (event.isComposing || event.repeat) return
      const chord = restartChord(event)
      // Keep normal keyboard navigation available while recording.
      if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) return
      if (event.key === 'Enter' || event.key === ' ') {
        if (!chord) return
      }
      event.preventDefault()
      event.stopPropagation()
      if (!chord) return
      if (chord !== 'Esc') onChange({ ...value, shortcut: chord })
      setRecording(false)
    }
    window.addEventListener('keydown', record, true)
    return () => window.removeEventListener('keydown', record, true)
  }, [open, recording, onChange, value])

  return (
    <GlassModal title="Typing Settings" open={open} setOpen={next => {
      setRecording(false)
      setOpen(next)
    }}>
      <div className="typing-settings">
        <fieldset>
          <legend>Restart shortcut</legend>
          <div className="typing-shortcuts">
            {PRESETS.map(shortcut => (
              <button key={shortcut} type="button" aria-pressed={value.shortcut === shortcut} onClick={() => {
                onChange({ ...value, shortcut })
                setRecording(false)
              }}>{shortcut}</button>
            ))}
          </div>
          <button type="button" className="typing-record" aria-pressed={recording} onClick={() => setRecording(!recording)}>
            {recording ? 'Cancel recording' : 'Record custom shortcut'}
          </button>
          <p className="typing-settings-note" role="status">
            {recording ? 'Press a shortcut, such as Ctrl + K. Press Esc to cancel.' : `Press ${value.shortcut} to restart.`}
          </p>
        </fieldset>
        <div className="typing-setting-scale">
          <RangeSlider label="Word font size" theme={theme} color="#ff375f" min={20} max={48}
            value={value.fontSize} showValue={false} onChange={fontSize => onChange({ ...value, fontSize })} />
          <output>{value.fontSize}px</output>
        </div>
        <div className="typing-setting-scale">
          <RangeSlider label="Keyboard size" theme={theme} color="#ff375f" min={70} max={130}
            value={value.keyboardSize} showValue={false} onChange={keyboardSize => onChange({ ...value, keyboardSize })} />
          <output>{value.keyboardSize}%</output>
        </div>
      </div>
    </GlassModal>
  )
}
