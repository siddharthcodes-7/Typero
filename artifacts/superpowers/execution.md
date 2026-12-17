# Execution Log — Type Stage Width, Borderless Canvas, Centered Tape & Read Ahead Fixes

## Completed Steps
1. **Borderless Stage & Wide Reading Measure (`src/styles.css`, `src/lib/typingPreferences.ts`, `src/pages/MonkeyTypePage.tsx`)**
   - Removed all borders, outlines (including `:focus-visible`), shadows, and card backgrounds around `.monkey-viewport-wrap` and `.monkey-words-viewport` across Normal, Tape, and Read Ahead modes.
   - Expanded `.workspace-content:has(.monkey-page)` and `.monkey-page` to `min(92vw, 1280px)` / `1280px` max width.
   - Raised default `fontSize` to `32` (`2rem`), adjusted line height to `Math.round(fontSize * 1.65)` (`53px` default), and switched inter-word spacing to `column-gap: 0.55em` so 7–9 words fit comfortably per line on desktop while preserving the user `Word font size` slider.

2. **Centered Tape Mode & Soft Edge Fades (`src/pages/MonkeyTypePage.tsx`, `src/styles.css`)**
   - Updated horizontal tape offset calculation to signed `Math.round(viewportWidth * anchorRatio - tapeTarget)` so character 0 starts horizontally centered (`tapeMargin` default `50%`) and glides right-to-left seamlessly, snapping instantly on initial idle/reset (`.is-instant`).
   - Applied `mask-image: linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)` (and `-webkit-mask-image`) on `.monkey-viewport-wrap:not([data-tape="off"]) .monkey-words-viewport`.

3. **Read Ahead Fixes (`src/pages/MonkeyTypePage.tsx`, `src/styles.css`)**
   - Restricted mask activation (`readAheadMaskActive = readAheadActive && wordIndex >= 1`) so Word 1 (`wordIndex === 0`) remains completely uncovered and visible with the active `#ff375f` caret; masking begins on Word 2+.
   - Restyled `.monkey-read-ahead-mask` to a flat `3px`-radius rectangle (`height: 1.15em`, `px-1` `4px` horizontal padding, `#1a1d24` + `rgb(255 255 255 / 0.10)` in Obsidian Dark, `#e4e4e7` + `rgb(0 0 0 / 0.10)` in Aveno Light, flush `2px #ff375f` left bar, zero glow/shadow), anchored in the center alongside soft horizontal edge fades.

4. **Verification Results (Post-Final-Edit)**
   - `git status --short src/components/liquid-glass/`: clean (no changes inside `src/components/liquid-glass/`).
   - `npx tsc --noEmit && npm run build`: exited `0` (`✓ built in 1.56s`, Vite v8.4.3).
   - `npm test`: `15 passed (2.0m)` across all specs in `qa/react-redesign.spec.ts`.
   - Inspected screenshots: `00a_monkey_typing_dark.png`, `00c_monkey_typing_light.png`, `23_tape_centered_dark.png`, `21_read_ahead_dark.png`, `22_read_ahead_light.png`.
