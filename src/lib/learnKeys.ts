import type { Achievement, Unit } from '@/lib/runtime'

export type KeyRowGroup = 'all' | 'home' | 'top' | 'bottom' | 'modifiers' | 'numbers' | 'symbols'

export interface LearnKeyDef {
  id: string
  label: string
  group: Exclude<KeyRowGroup, 'all'>
  /** Normalized tokens searched inside unit definitions; empty means synthetic drill only. */
  matchChars: string[]
  /** Fallback text generator if no dedicated curriculum unit owns this key. */
  fallbackText?: string
  hint: string
}

export const KEY_ROW_OPTIONS: { value: KeyRowGroup; label: string }[] = [
  { value: 'all', label: 'All Keys' },
  { value: 'home', label: 'Home Row' },
  { value: 'top', label: 'Top Row' },
  { value: 'bottom', label: 'Bottom Row' },
  { value: 'modifiers', label: 'Shift / Caps' },
  { value: 'numbers', label: 'Numbers' },
  { value: 'symbols', label: 'Symbols' },
]

export const LEARN_KEYS: readonly LearnKeyDef[] = [
  // Home row
  ...(['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'] as const).map(ch => ({
    id: ch,
    label: ch.toUpperCase(),
    group: 'home' as const,
    matchChars: [ch],
    hint: `Home row letter "${ch.toUpperCase()}"`,
  })),
  { id: ';', label: ';', group: 'home', matchChars: [';'], hint: 'Home row semicolon' },
  { id: "'", label: "'", group: 'home', matchChars: ["'"], hint: 'Apostrophe & quotes' },

  // Top row
  ...(['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'] as const).map(ch => ({
    id: ch,
    label: ch.toUpperCase(),
    group: 'top' as const,
    matchChars: [ch],
    hint: `Top row letter "${ch.toUpperCase()}"`,
  })),
  { id: '[', label: '[', group: 'top', matchChars: ['['], hint: 'Left square bracket' },
  { id: ']', label: ']', group: 'top', matchChars: [']'], hint: 'Right square bracket' },
  { id: '\\', label: '\\', group: 'top', matchChars: ['\\'], hint: 'Backslash' },

  // Bottom row
  ...(['z', 'x', 'c', 'v', 'b', 'n', 'm'] as const).map(ch => ({
    id: ch,
    label: ch.toUpperCase(),
    group: 'bottom' as const,
    matchChars: [ch],
    hint: `Bottom row letter "${ch.toUpperCase()}"`,
  })),
  { id: ',', label: ',', group: 'bottom', matchChars: [','], hint: 'Comma separator' },
  { id: '.', label: '.', group: 'bottom', matchChars: ['.'], hint: 'Period punctuation' },
  { id: '/', label: '/', group: 'bottom', matchChars: ['/'], hint: 'Forward slash & division' },

  // Modifiers & Space
  { id: 'shift', label: 'Shift', group: 'modifiers', matchChars: ['A', 'H', 'S', 'J', 'G', 'K'], hint: 'Capitalization & opposite-hand Shift chords' },
  {
    id: 'caps',
    label: 'Caps',
    group: 'modifiers',
    matchChars: [],
    fallbackText: 'FF ff JJ jj DD dd KK kk SS ss AA ;; Ada Grace',
    hint: 'Rapid case transitions & Shift control',
  },
  {
    id: 'space',
    label: 'Space',
    group: 'modifiers',
    matchChars: [],
    fallbackText: 'f j f j d k d k s l s l a ; a ; fj dk sl a;',
    hint: 'Thumb spacebar cadence between short chunks',
  },

  // Numbers
  ...(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const).map(digit => ({
    id: digit,
    label: digit,
    group: 'numbers' as const,
    matchChars: [digit],
    hint: `Number row "${digit}"`,
  })),

  // Symbols
  { id: '`', label: '`', group: 'symbols', matchChars: ['`'], hint: 'Backtick & template strings' },
  { id: '~', label: '~', group: 'symbols', matchChars: [], fallbackText: '~~ ~a ~f ~j ~/ ~0 ~/', hint: 'Tilde (~ home path)' },
  { id: '!', label: '!', group: 'symbols', matchChars: ['!'], hint: 'Logical NOT & exclamation' },
  { id: '@', label: '@', group: 'symbols', matchChars: ['@'], hint: 'Decorators & handles' },
  { id: '#', label: '#', group: 'symbols', matchChars: ['#'], hint: 'Hash & comments' },
  { id: '$', label: '$', group: 'symbols', matchChars: ['$'], hint: 'Dollar prefix & variables' },
  { id: '%', label: '%', group: 'symbols', matchChars: ['%'], hint: 'Modulo operator' },
  { id: '^', label: '^', group: 'symbols', matchChars: ['^'], hint: 'Bitwise XOR' },
  { id: '&', label: '&', group: 'symbols', matchChars: ['&'], hint: 'Logical & bitwise AND' },
  { id: '*', label: '*', group: 'symbols', matchChars: ['*'], hint: 'Multiply & pointers' },
  { id: '(', label: '(', group: 'symbols', matchChars: ['('], hint: 'Open parenthesis' },
  { id: ')', label: ')', group: 'symbols', matchChars: [')'], hint: 'Close parenthesis' },
  { id: '-', label: '-', group: 'symbols', matchChars: ['-'], hint: 'Minus & kebab-case' },
  { id: '_', label: '_', group: 'symbols', matchChars: ['_'], hint: 'Underscore & snake_case' },
  { id: '=', label: '=', group: 'symbols', matchChars: ['='], hint: 'Assignment & equality' },
  { id: '+', label: '+', group: 'symbols', matchChars: ['+'], hint: 'Plus & increment' },
  { id: '{', label: '{', group: 'symbols', matchChars: ['{'], hint: 'Open brace' },
  { id: '}', label: '}', group: 'symbols', matchChars: ['}'], hint: 'Close brace' },
  { id: ':', label: ':', group: 'symbols', matchChars: [':'], hint: 'Colon & slices' },
  { id: '"', label: '"', group: 'symbols', matchChars: ['"'], hint: 'Double quote strings' },
  { id: '<', label: '<', group: 'symbols', matchChars: ['<'], hint: 'Less than & generics' },
  { id: '>', label: '>', group: 'symbols', matchChars: ['>'], hint: 'Greater than & arrows' },
  { id: '?', label: '?', group: 'symbols', matchChars: ['?'], hint: 'Ternary & question mark' },
  { id: '|', label: '|', group: 'symbols', matchChars: ['|'], hint: 'Pipe & logical OR' },
] as const

export interface UnitKeyMatch {
  achievementIndex: number
  unitIndex: number
  unit: Unit
}

export function findUnitsForKey(curriculum: Achievement[], keyDef: LearnKeyDef): UnitKeyMatch[] {
  if (!keyDef.matchChars.length) return []
  const matches: UnitKeyMatch[] = []

  curriculum.forEach((achievement, achievementIndex) => {
    achievement.units.forEach((unit, unitIndex) => {
      const addedTokens = (unit.added ?? '').split(/\s+/).filter(Boolean)
      const hitInAdded = keyDef.matchChars.some(ch => addedTokens.includes(ch))
      const hitInTasks =
        addedTokens.length === 0 &&
        unit.tasks.some(task => keyDef.matchChars.some(ch => task.text.includes(ch)))
      if (hitInAdded || hitInTasks) {
        matches.push({ achievementIndex, unitIndex, unit })
      }
    })
  })

  return matches
}

export function buildFocusedKeyDrill(keyDef: LearnKeyDef, match?: UnitKeyMatch): string {
  if (keyDef.fallbackText) return keyDef.fallbackText
  if (match && match.unit.tasks.length > 0) {
    return match.unit.tasks[0].text
  }
  const ch = keyDef.id.length === 1 ? keyDef.id : 'f'
  const anchors = ['f', 'j', 'd', 'k']
  return anchors.map(anchor => `${ch}${ch}${ch} ${ch}${anchor} ${anchor}${ch}`).join(' ')
}
