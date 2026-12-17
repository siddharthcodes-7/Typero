import { memo, type CSSProperties } from 'react'

interface KeyDef {
  id: string
  label: string
  shiftLabel?: string
  units?: number
}

const KEYBOARD_ROWS: readonly KeyDef[][] = [
  [
    { id: '`', label: '`', shiftLabel: '~' },
    { id: '1', label: '1', shiftLabel: '!' },
    { id: '2', label: '2', shiftLabel: '@' },
    { id: '3', label: '3', shiftLabel: '#' },
    { id: '4', label: '4', shiftLabel: '$' },
    { id: '5', label: '5', shiftLabel: '%' },
    { id: '6', label: '6', shiftLabel: '^' },
    { id: '7', label: '7', shiftLabel: '&' },
    { id: '8', label: '8', shiftLabel: '*' },
    { id: '9', label: '9', shiftLabel: '(' },
    { id: '0', label: '0', shiftLabel: ')' },
    { id: '-', label: '-', shiftLabel: '_' },
    { id: '=', label: '=', shiftLabel: '+' },
    { id: 'backspace', label: 'Backspace', units: 8 },
  ],
  [
    { id: 'tab', label: 'Tab', units: 6 },
    { id: 'q', label: 'Q' },
    { id: 'w', label: 'W' },
    { id: 'e', label: 'E' },
    { id: 'r', label: 'R' },
    { id: 't', label: 'T' },
    { id: 'y', label: 'Y' },
    { id: 'u', label: 'U' },
    { id: 'i', label: 'I' },
    { id: 'o', label: 'O' },
    { id: 'p', label: 'P' },
    { id: '[', label: '[', shiftLabel: '{' },
    { id: ']', label: ']', shiftLabel: '}' },
    { id: '\\', label: '\\', shiftLabel: '|', units: 6 },
  ],
  [
    { id: 'capslock', label: 'Caps', units: 7 },
    { id: 'a', label: 'A' },
    { id: 's', label: 'S' },
    { id: 'd', label: 'D' },
    { id: 'f', label: 'F' },
    { id: 'g', label: 'G' },
    { id: 'h', label: 'H' },
    { id: 'j', label: 'J' },
    { id: 'k', label: 'K' },
    { id: 'l', label: 'L' },
    { id: ';', label: ';', shiftLabel: ':' },
    { id: "'", label: "'", shiftLabel: '"' },
    { id: 'enter', label: 'Enter', units: 9 },
  ],
  [
    { id: 'shift', label: 'Shift', units: 9 },
    { id: 'z', label: 'Z' },
    { id: 'x', label: 'X' },
    { id: 'c', label: 'C' },
    { id: 'v', label: 'V' },
    { id: 'b', label: 'B' },
    { id: 'n', label: 'N' },
    { id: 'm', label: 'M' },
    { id: ',', label: ',', shiftLabel: '<' },
    { id: '.', label: '.', shiftLabel: '>' },
    { id: '/', label: '/', shiftLabel: '?' },
    { id: 'shiftright', label: 'Shift', units: 11 },
  ],
  [{ id: ' ', label: 'Space', units: 30 }],
]

const SHIFTED_TO_BASE: Record<string, string> = {
  '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', _: '-', '+': '=',
  '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
}

export function normalizeKeyId(key: string): { id: string; shifted: boolean } {
  if (key === ' ') return { id: ' ', shifted: false }
  if (key === 'Backspace') return { id: 'backspace', shifted: false }
  if (key === 'Shift') return { id: 'shift', shifted: false }
  if (key in SHIFTED_TO_BASE) return { id: SHIFTED_TO_BASE[key], shifted: true }
  const lower = key.toLowerCase()
  const shifted = key.length === 1 && key !== lower && key === key.toUpperCase()
  return { id: lower, shifted }
}

export const MonkeyKeyboard = memo(function MonkeyKeyboard({
  nextChar,
  pressedKey,
  size,
  legend,
}: {
  nextChar: string
  pressedKey: string | null
  size: number
  legend: 'lowercase' | 'uppercase' | 'blank'
}) {
  const expected = normalizeKeyId(nextChar)

  return (
    <div className="monkey-keyboard" style={{ '--keyboard-scale': size / 100 } as CSSProperties} role="group" aria-label="On-screen keyboard">
      {KEYBOARD_ROWS.map((row, rowIdx) => (
        <div key={rowIdx} className="monkey-key-row">
          {row.map(keyDef => {
            const isNext =
              nextChar.length > 0 &&
              (keyDef.id === expected.id || (keyDef.id.startsWith('shift') && expected.shifted))
            const isPressed = pressedKey === keyDef.id

            return (
              <kbd
                key={keyDef.id}
                style={{ gridColumn: `${keyDef.id === ' ' ? '16 / ' : ''}span ${keyDef.units ?? 4}` }}
                data-key={keyDef.id}
                data-legend={legend}
                aria-label={keyDef.label}
                data-next={isNext ? 'true' : undefined}
                data-pressed={isPressed ? 'true' : undefined}
                className={[
                  'monkey-key',
                  isNext ? 'is-next' : '',
                  isPressed ? 'is-pressed' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span>{legend === 'blank' ? '' : legend === 'lowercase' ? keyDef.label.toLowerCase() : keyDef.label}</span>
              </kbd>
            )
          })}
        </div>
      ))}
    </div>
  )
})
