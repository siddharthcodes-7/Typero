import { memo } from 'react'

interface KeyDef {
  id: string
  label: string
  shiftLabel?: string
  width?: 'wide' | 'xwide' | 'space'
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
  ],
  [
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
  ],
  [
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
  ],
  [
    { id: 'shift', label: 'shift', width: 'wide' },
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
    { id: 'backspace', label: '⌫', width: 'wide' },
  ],
  [{ id: ' ', label: 'space', width: 'space' }],
]

const SHIFTED_TO_BASE: Record<string, string> = {
  '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', _: '-', '+': '=',
  '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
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
}: {
  nextChar: string
  pressedKey: string | null
}) {
  const expected = normalizeKeyId(nextChar)

  return (
    <div className="monkey-keyboard" role="group" aria-label="On-screen keyboard">
      {KEYBOARD_ROWS.map((row, rowIdx) => (
        <div key={rowIdx} className="monkey-key-row">
          {row.map(keyDef => {
            const isNext =
              nextChar.length > 0 &&
              (keyDef.id === expected.id || (keyDef.id === 'shift' && expected.shifted))
            const isPressed = pressedKey !== null && pressedKey === keyDef.id

            return (
              <kbd
                key={keyDef.id}
                data-key={keyDef.id}
                data-next={isNext ? 'true' : undefined}
                data-pressed={isPressed ? 'true' : undefined}
                className={[
                  'monkey-key',
                  keyDef.width ? `monkey-key-${keyDef.width}` : '',
                  isNext ? 'is-next' : '',
                  isPressed ? 'is-pressed' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {keyDef.label}
              </kbd>
            )
          })}
        </div>
      ))}
    </div>
  )
})
