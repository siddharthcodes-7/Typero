import { clampCustomInputText } from './antiCheat'
import { DEFAULT_CUSTOM_TEXT, MONKEYTYPE_LANGUAGES } from './monkeytypeData'

export const categories = ['Behavior', 'Input', 'Sound', 'Caret', 'Appearance', 'Keyboard', 'Reset'] as const
export type Category = Exclude<typeof categories[number], 'Reset'>
const choice = <T extends string>(category: Category, label: string, options: readonly T[], initial: T) =>
  ({ kind: 'choice' as const, category, label, options, initial })
const toggle = (category: Category, label: string, initial = false) =>
  ({ kind: 'toggle' as const, category, label, initial })
const range = (category: Category, label: string, min: number, max: number, initial: number, unit = '') =>
  ({ kind: 'range' as const, category, label, min, max, initial, unit })
const number = (category: Category, label: string, min: number, max: number, initial: number, unit = '') =>
  ({ kind: 'number' as const, category, label, min, max, initial, unit })

export const settings = {
  difficulty: choice('Behavior', 'Test difficulty', ['normal', 'expert', 'master'], 'normal'),
  restart: choice('Behavior', 'Quick restart shortcut', ['off', 'tab', 'tab + enter', 'esc', 'enter', 'custom'], 'tab + enter'),
  blindMode: toggle('Behavior', 'Blind mode'),
  quickEnd: toggle('Behavior', 'Quick end', true),
  confidenceMode: choice('Behavior', 'Confidence mode', ['off', 'on', 'max'], 'off'),
  minWpm: choice('Behavior', 'Min WPM', ['off', 'custom'], 'off'),
  minWpmValue: number('Behavior', 'Minimum WPM threshold', 1, 500, 50, ' WPM'),
  minAccuracy: choice('Behavior', 'Min accuracy', ['off', 'custom'], 'off'),
  minAccuracyValue: number('Behavior', 'Minimum accuracy threshold', 1, 100, 90, '%'),
  britishEnglish: toggle('Behavior', 'British English'),
  freedomMode: toggle('Input', 'Freedom mode'),
  strictSpace: toggle('Input', 'Strict space'),
  stopOnError: choice('Input', 'Stop on error', ['off', 'word', 'letter'], 'off'),
  indicateTypos: choice('Input', 'Indicate typos', ['off', 'below', 'replace'], 'off'),
  hideExtraLetters: toggle('Input', 'Hide extra letters'),
  lazyMode: toggle('Input', 'Lazy mode'),
  soundOnClick: choice('Sound', 'Sound on click', ['off', 'click', 'mechanical', 'pop', 'typewriter', 'beep'], 'off'),
  soundOnError: choice('Sound', 'Sound on error', ['off', 'damage', 'buzz', 'soft'], 'off'),
  soundVolume: range('Sound', 'Sound volume', 0, 100, 50, '%'),
  timeWarning: choice('Sound', 'Play time warning', ['off', '1s', '3s', '5s', '10s'], 'off'),
  smoothCaret: choice('Caret', 'Smooth caret', ['off', 'slow', 'medium', 'fast'], 'medium'),
  caretStyle: choice('Caret', 'Caret style', ['off', 'default', 'block', 'outline', 'underline'], 'default'),
  paceCaret: choice('Caret', 'Pace caret', ['off', 'avg', 'pb', 'custom'], 'off'),
  paceWpm: number('Caret', 'Pace caret speed', 1, 500, 60, ' WPM'),
  fontSize: range('Appearance', 'Word font size', 18, 56, 32, 'px'),
  readAhead: toggle('Appearance', 'Read ahead'),
  readAheadLead: range('Appearance', 'Read ahead lead', 1, 5, 2, ' words'),
  tapeMode: choice('Appearance', 'Tape mode', ['off', 'letter', 'word'], 'off'),
  tapeMargin: range('Appearance', 'Tape margin', 10, 90, 50, '%'),
  smoothLineScroll: toggle('Appearance', 'Smooth line scroll', true),
  showAllLines: toggle('Appearance', 'Show all lines'),
  maxLineWidth: range('Appearance', 'Max line width', 50, 100, 0, '%'),
  highlightMode: choice('Appearance', 'Highlight mode', ['letter', 'word', 'next word'], 'letter'),
  liveProgress: toggle('Appearance', 'Live progress', true),
  liveWpm: toggle('Appearance', 'Live WPM'),
  liveAccuracy: toggle('Appearance', 'Live accuracy'),
  liveBurst: toggle('Appearance', 'Live burst'),
  capsLockWarning: toggle('Appearance', 'Caps Lock warning', true),
  outOfFocusWarning: toggle('Appearance', 'Out-of-focus warning', true),
  decimalPlaces: toggle('Appearance', 'Always show decimal places'),
  keymapMode: choice('Keyboard', 'Keymap mode', ['off', 'static', 'react', 'next'], 'next'),
  keyboardSize: range('Keyboard', 'Keyboard size', 70, 130, 100, '%'),
  keymapLegend: choice('Keyboard', 'Keymap legend style', ['lowercase', 'uppercase', 'blank'], 'uppercase'),
}

export const testOptions = {
  mode: choice('Behavior', 'Test mode', ['time', 'words', 'quote', 'zen', 'custom'], 'time'),
  duration: number('Behavior', 'Test duration', 0, 3600, 30, 's'),
  wordCount: number('Behavior', 'Word count', 1, 2000, 50),
  language: choice('Behavior', 'Language / word list', MONKEYTYPE_LANGUAGES.map(list => list.id), 'english'),
  quoteGroup: choice('Behavior', 'Quote length', ['all', 'short', 'medium', 'long', 'thicc'], 'medium'),
  punctuation: toggle('Input', 'Punctuation'),
  numbers: toggle('Input', 'Numbers'),
}

export const fields = { ...settings, ...testOptions }
export type FieldKey = keyof typeof fields
export type SettingKey = keyof typeof settings
export const settingKeys = Object.keys(settings) as SettingKey[]
export const fieldKeys = Object.keys(fields) as FieldKey[]
export type TypingPreferences = { [K in FieldKey]: (typeof fields)[K]['initial'] } & {
  customShortcut: string
  customText: string
}

const storageKey = 'typero.monkey.settings'
export const defaultPreferences = {
  ...Object.fromEntries(fieldKeys.map(key => [key, fields[key].initial])),
  customShortcut: '',
  customText: DEFAULT_CUSTOM_TEXT,
} as TypingPreferences

export function updatePreference(value: TypingPreferences, key: FieldKey, input: unknown): TypingPreferences {
  const field = fields[key]
  let next: string | number | boolean
  if (field.kind === 'choice') {
    next = field.options.find(option => option === input) ?? field.initial
  } else if (field.kind === 'toggle') {
    next = typeof input === 'boolean' ? input : field.initial
  } else {
    next = typeof input === 'number' && Number.isFinite(input) && !(key === 'maxLineWidth' && input === 0)
      ? Math.min(field.max, Math.max(field.min, Math.round(input))) : field.initial
  }
  return { ...value, [key]: next }
}

export function readTypingPreferences(): TypingPreferences {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (stored && typeof stored === 'object') {
      const value = fieldKeys.reduce((result, key) => updatePreference(result, key, stored[key]), defaultPreferences)
      return {
        ...value,
        customShortcut: typeof stored.customShortcut === 'string' && stored.customShortcut.length <= 60 &&
          !isCommandPaletteShortcut(stored.customShortcut) ? stored.customShortcut : '',
        customText: typeof stored.customText === 'string' ? clampCustomInputText(stored.customText) : DEFAULT_CUSTOM_TEXT,
      }
    }
    const old = JSON.parse(localStorage.getItem('typero.monkey.typingSettings') ?? 'null')
    let migrated = updatePreference(defaultPreferences, 'fontSize', old?.fontSize)
    migrated = updatePreference(migrated, 'keyboardSize', old?.keyboardSize)
    migrated = updatePreference(migrated, 'language', localStorage.getItem('typero.monkey.language'))
    if (localStorage.getItem('typero.monkey.showKeyboard') === 'false') migrated.keymapMode = 'off'
    const shortcut = typeof old?.shortcut === 'string' ? old.shortcut.trim() : ''
    if (shortcut) {
      const restart = settings.restart.options.find(option => option === shortcut.toLowerCase())
      if (restart) migrated.restart = restart
      else if (shortcut.length <= 60 && !isCommandPaletteShortcut(shortcut)) {
        migrated.restart = 'custom'
        migrated.customShortcut = shortcut
      }
    }
    return migrated
  } catch {
    return defaultPreferences
  }
}

export function saveTypingPreferences(value: TypingPreferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value))
    window.dispatchEvent(new CustomEvent('typero:save', { detail: storageKey }))
  } catch {}
}

const shortcuts = { off: '', tab: 'Tab', 'tab + enter': 'Tab + Enter', esc: 'Esc', enter: 'Enter' }
export function restartShortcut(value: TypingPreferences) {
  return value.restart === 'custom' ? value.customShortcut : shortcuts[value.restart]
}

export const commandPaletteShortcut = 'Ctrl + Shift + P'
export function isCommandPaletteShortcut(chord: string) {
  return chord === commandPaletteShortcut || chord === 'Shift + Meta + P'
}

export function restartChord(event: KeyboardEvent) {
  const { key, ctrlKey, altKey, shiftKey, metaKey } = event
  if (event.repeat || event.isComposing || ['Alt', 'AltGraph', 'Control', 'Dead', 'Meta', 'Shift', 'Unidentified'].includes(key)) return ''
  if (!(ctrlKey || altKey || metaKey) && (key.length === 1 || key === 'Backspace' ||
      shiftKey && (key === 'Tab' || key === 'Enter'))) return ''
  const label = key === 'Escape' ? 'Esc' : key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key
  return [ctrlKey && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', metaKey && 'Meta', label].filter(Boolean).join(' + ')
}

export function fuzzyMatch(query: string, label: string) {
  const text = label.toLowerCase()
  return query.toLowerCase().trim().split(/\s+/).every(term => {
    let at = 0
    for (const char of term) {
      at = text.indexOf(char, at)
      if (at < 0) return false
      at++
    }
    return true
  })
}
