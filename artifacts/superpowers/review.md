# Code & QA Review — Type Stage, Centered Tape & Read Ahead Refinement

## Scope Reviewed
- `src/lib/typingPreferences.ts`, `src/pages/MonkeyTypePage.tsx`, `src/styles.css`
- `qa/react-redesign.spec.ts` (`15` Playwright specs)
- Screenshots: `00a_monkey_typing_dark.png`, `00c_monkey_typing_light.png`, `23_tape_centered_dark.png`, `21_read_ahead_dark.png`, `22_read_ahead_light.png`

## Findings by Severity

### Blocker
None.

### Major
None.

### Minor
1. **Focus ring replaced on `.monkey-viewport-wrap` to match borderless canvas requirement**
   - `.monkey-viewport-wrap:focus-visible` outline was removed (`outline: none`) so no box outline appears around the typing stage when focused (`qa/react-redesign.spec.ts` line 514 updated accordingly); keyboard focus state remains communicated via the active `#ff375f` caret and unblurred clear word stream.

### Nit
1. **Centered start uses signed CSS transform offset on `.monkey-words-inner`**
   - Initial idle state uses `.is-instant` when `phase === 'idle' && wordIndex === 0 && currentInput.length === 0` so resets snap to center (`50%`) cleanly without sliding in from `x = 0`.
2. **Existing tests for user-customized `tapeMargin` slider values**
   - Playwright verified centered start at the default `50%` margin (`23_tape_centered_dark.png`), while custom `tapeMargin` percentages (`10%–90%`) reuse the same formula `viewportWidth * anchorRatio - tapeTarget`.
