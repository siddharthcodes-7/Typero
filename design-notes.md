# Typero UI Design Notes & Codebase Audit

## 1. Phase 1 Skill Reconciliation (max 40 lines)
- **Dark OLED pattern & FAQ/Documentation landing** (`MASTER.md`): **rejected** because locked decision 5.2 requires a single focus-first typing stage (`100svh`, no landing sections/FAQ/marketing).
- **Primary `#1E293B` / Accent `#22C55E` palette & light-mode-not-recommended** (`MASTER.md`): **rejected** because locked theme palettes in 5.3/6.3 (`noir` `#ef233c`, `abyss` `#00ff88`, `paper` `#fafaf8`/`#2e6fff`) win.
- **JetBrains Mono + IBM Plex Sans pairing** (`MASTER.md`, typography): **rejected** for UI headings because locked themes specify Manrope (`noir`), Orbitron+JetBrains Mono (`abyss`), and Plus Jakarta Sans (`paper`); JetBrains Mono **adopted** for `--font-code`.
- **No emojis as structural icons / SVG icons only** (`MASTER.md`): **already covered** in Section 1 rule 5 and 6.1 markup (caret dot, SVG sparkline, semantic text labels).
- **Cursor pointer on all clickable elements** (`MASTER.md`, UX): **adopted** on `button`, theme radios (`label`), and `.btn` / `.seg` controls.
- **44px minimum touch targets on mobile** (`SKILL.md` & Section 3.2): **adopted** in `@media (max-width: 860px)` for `.seg`, `.btn-restart`, `.btn`, and `.theme-switch label`.
- **Visible keyboard focus ring & unobstructed focus** (`MASTER.md`, UX focus-visible): **already covered** via `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }` and radio `:has(input:focus-visible)` ring.
- **`prefers-reduced-motion: reduce` support** (`MASTER.md`, UX): **already covered** in Section 12 CSS + `reduced.matches` checks in `ui.js` (disables sweep, scan, pencil-write, caret glide, scroll smooth, and count-up).
- **4.5:1 UI text contrast, 3:1 large numerals/untyped code, no color-only meaning** (`MASTER.md`, UX chart): **already covered** via tuned theme tokens (verified by `qa/contrast.py`) and `#diffBadge` / `[data-status="diff"]` text labels alongside difficulty color.
- **Excessive motion limit (1-2 key elements max)** (`ux-guidelines.csv`): **already covered** by Section 5.2/5.3 (only caret glide, chrome fade, results count-up, plus one signature moment per theme).
- **Compact badge nowrap / no wrapping labels** (`ux-guidelines.csv`): **already covered** via `.seg { white-space: nowrap }` and single-line `.badge` / `.tab` header.
- **Layout-shifting hovers avoided** (`MASTER.md`): **already covered** (`color`, `background-color`, `border-color`, `box-shadow` transitions only; zero `scale`/`translate` hover shifts).
- **Custom sparkline SVG (`WPM over time`) + contextual summary facts** (`chart` / `ui.js`): **already covered** cleanly in 6.4 `results__spark` SVG with accessible `role="img"` and `<dl>` breakdown.
- **Responsive breakpoints (375px / 860px / 1620px) & zero horizontal scroll** (`MASTER.md`, UX): **already covered** in Section 11 media queries (`overflow-x` prevented, mobile `70svh` editor).
- **Glassmorphism restricted to Noir header** (Section 3.2): **already covered** via `[data-theme="noir"] .bar` backdrop blur only; no glassmorphism on cards, Abyss, or Paper.

---

## 2. Phase 2 Audit & Contract Map (`4.1`)

### Key Grep Findings
- **Theme key & values**: `files/index.html:10` and `files/script.js:91-92` use `localStorage.getItem("typero_theme")` with `"ui-1"` (Paper), `"ui-2"` (Noir), `"ui-3"` (Abyss). Migrated once in `<head>` to `typero.theme` (`paper`, `noir`, `abyss`).
- **Character & Line structure**: `files/script.js:898` and `:1058` previously appended flat `<span class="ch token-* char-untyped">` spans directly into `#text` (`textEl`) with `"\n"` characters; characters were NOT grouped into `.code-line` elements and `.cur` was not placed on `spans[st.pos]`.
- **Typing engine & scoring (kept untouched)**: `typeChar` (`1074`), `backspace` (`1106`), `skipIndent` (`1065`), `getStats` (`1005`), `updateStats` (`1023`), `tokenizeCode` (`394`), `loadPool` (`209`), and `./data/*.json` pipeline remain untouched.

| # | Role | Found Selector / Binding | Action Taken / Target Contract |
|---|---|---|---|
| 1 | Language buttons | `#lang-group`, `.seg-btn[data-lang]`, `bindSegmented(langGroup, "lang", ...)` | Wrap in `<div id="lang-group" class="setup__group" role="group" aria-label="Language">`; class `seg seg-btn active`; keep `data-lang` |
| 2 | Difficulty buttons | `#diff-group`, `.seg-btn[data-diff]`, `bindSegmented(diffGroup, "diff", ...)` | Wrap in `<div id="diff-group" class="setup__group" role="group" aria-label="Difficulty">`; class `seg seg-btn active`; keep `data-diff` |
| 3 | Mode buttons | `#mode-group`, `.mode-btn[data-mode]` | Wrap in `<div id="mode-group" class="setup__group" role="group" aria-label="Mode">`; class `seg mode-btn active`; keep `data-mode` |
| 4 | Length buttons | `#mode-sub`, `renderModeSub()` creating `.sub-btn`, `#custom-modal` + `#custom-form` + `#custom-input` | Wrap `#mode-sub` as `<div id="mode-sub" class="setup__group" role="group" aria-label="Length">`; buttons get `seg sub-btn`; keep `#custom-modal` |
| 5 | Active state | `syncGroupActive()` toggles `.active` + `aria-pressed`; `renderModeSub()` sets `.active` + `aria-pressed` | Use Hook D helper (`markPressed` / `syncGroupActive`) setting both `.active` and `aria-pressed="true\|false"` |
| 6 | Restart button | `#restart` (`script.js:1268`) | Add `class="btn-restart chrome"` + `data-action="restart"`, move inside `.readout`, keep `id="restart"` |
| 7 | Stats | `#live-stats`, `#wpm`, `#acc`, `#time`, `#lines-stat`, `#lines-prog` | Keep all IDs; `.readout#live-stats` with `.stat--primary` on WPM, `.stat` blocks for accuracy/lines/time + `.progress` |
| 8 | Code container | `#code` (`codeEl`) wrapping `#cursor` + `#text` (`textEl`) | `#codeScroll` (`div.editor__body`) scrolls and hosts `<div class="code" id="code">` + `<i class="caret" id="caret">` |
| 9 | Code lines | Flat children of `#text` (not grouped by line) | Update render helper (`startRun` + `appendCodeChunk`, Hook E) to group characters into `<div class="code-line">` inside `#code` |
| 10 | Characters | `<span class="ch ...">` in `spans[]` (`createCharSpan`) | Keep `<span class="ch ...">` (`SEL.ch: ".ch"`) |
| 11 | Char states | `paint()` toggled `char-correct` / `char-incorrect` / `char-untyped` (no `.cur`) | Emit canonical `ok` / `bad` / `cur` alongside semantic `char-*` state classes; keep `spans[st.pos].classList.add("cur")` updated in O(1) |
| 12 | Newline markers | `span.ch.nl` with `textContent = "\n"` | `span.ch.nl` with `textContent = "⏎"` inside trailing `<div class="code-line">` so `white-space: pre-wrap` never double-breaks |
| 13 | Syntax colors | `tokenizeCode()` emits `.token-keyword`, `.token-function`, `.token-type`, `.token-string`, `.token-number`, `.token-comment`, `.token-operator`, `.token-variable`, `.token-bracket-1..3`, `.token-symbol` | Alias all `.token-*` selectors in `style.css` section 7 to `--tok-*` tokens (zero inline styles) |
| 14 | Panel title | `#title` + `#lang-badge` (showing duplicate lang / `" · Xs sprint"`) | Hook C sets `#snippetTitle` (file name like `solution.py` or problem title) and updates `[data-status="lang"]`; delete `#lang-badge` & `"sprint"` |
| 15 | Difficulty badge | `#diff-badge` | Replace with `<span class="badge" id="diffBadge" data-badge="diff" data-diff="easy">` + `[data-status="diff"]`, synced by Hook C |
| 16 | Footer hint | `<p class="hint">` ("The timer starts on your first keystroke...") | Move into `.status` footer `<span class="hint">Timer starts on your first key. Esc restarts.</span>` |
| 17 | Themes control | `#themesToggleBtn`, `#themesPopover`, `.theme-switcher-wrap`, `applyTheme()` | **Deleted** from HTML/CSS/JS; replaced by `<fieldset class="theme-switch">` + `ui.js` `setTheme()` |
| 18 | Old theme storage | `THEME_KEY = "typero_theme"`, values `"ui-1"`, `"ui-2"`, `"ui-3"` | Migrated once in `<head>` (`ui-1 -> paper`, `ui-2 -> noir`, `ui-3 -> abyss`), stored under `typero.theme` |
| 19 | Old decorations | `.theme-bg-ui1/2/3`, `#mouseLight`, `.term-dots`, `blueprintAnimTimer`, `replayAnimation`, `.px-fog-layer` | **Deleted** from HTML/CSS/JS; replaced by Section 10 theme signatures (`noir-sweep`, `abyss-scan`, `pencil-write`) |
| 20 | Existing scroll logic | `targetScrollTop`, `codeEl.scrollTop`, `ensureCursorVisible()`, `codeEl.addEventListener("scroll", ...)` | **Deleted** from `script.js`; `ui.js` owns smooth `#codeScroll` positioning (~38% band) |
| 21 | Existing caret | `#cursor`, `cursorEl`, `positionCursor()`, `getActiveGlyphRect()`, `markTypingActive()`, `idleTimer`, `moveCursor()` | **Deleted** from HTML/CSS/JS; replaced by `#caret` + `.cur` + `ui.js` `syncCaret()` |
| 22 | End of test | `finish()` (`script.js:1131`) | Hook A calls `window.TyperoUI?.showResults(...)` (plus Hook B `TyperoUI.onNext = () => nextProblem()` & `HideResults` on reset) |

---

## 3. Phase 5 Skill Audit (`design-system/typero/MASTER.md` & `SKILL.md`)
- [x] **No emojis used as icons**: Zero emoji glyphs in `files/index.html`, `files/ui.js`, or `files/script.js` (uses SVG sparkline, CSS swatch/caret shapes, and SVG sliders icon in Custom button).
- [x] **All icons from consistent SVG/semantic set**: Custom button uses clean 2px-stroke SVG (`SLIDERS_ICON`) and Results uses vector `<svg class="results__spark">` (`aria-label`).
- [x] **`cursor: pointer` on clickable elements**: Applied on `button`, `.theme-switch label`, and `.theme-switch input`.
- [x] **Hover states with smooth transitions without layout shift**: `color`, `background-color`, `border-color`, `box-shadow` transitions (`0.12s`–`0.35s`), no `scale()` or layout-shifting transforms on hover.
- [x] **Contrast requirements (`qa/contrast.py`)**: Light mode (`paper`): `ink-3` `4.8:1` (`>= 4.5:1`), `wrong chip` `5.3:1`, lowest untyped syntax `3.1:1` (`>= 3.0:1`), accent `#2e6fff` `4.2:1` (used for focus rings, graphic lines, and large numerals >= 34px). Dark modes (`noir`, `abyss`): `ink-3` `5.0:1`/`5.1:1`, `accent` `4.9:1`/`14.7:1`, `wrong chip` `5.2:1`/`5.6:1`, lowest untyped token `3.2:1`/`3.1:1`.
- [x] **Visible focus states for keyboard navigation**: `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }` plus `.theme-switch label:has(input:focus-visible)`; `Tab` traversal verified across all header/setup/readout/editor controls in `idle`.
- [x] **`prefers-reduced-motion` respected**: Covered by Section 12 `@media (prefers-reduced-motion: reduce)` (`0.001ms` duration, `.caret { transition: none }`) and `ui.js` `reduced.matches` checks; note `page.emulateMedia()` is unsupported in the browser QA sandbox so runtime emulation remains unverified in a live browser.
- [x] **Responsive & mobile touch targets (`>=44px` on mobile, zero horizontal overflow)**: Verified at `390x844` (`44x44` swatches, `44px` `.seg` / `.btn-restart` / `#results` buttons, `359.2px <= 375.2px` max container right across `noir`, `abyss`, `paper`) and desktop (`1620x860` & `810x430` zoom equivalent).
- [x] **No content hidden behind fixed navbars & no horizontal scroll**: Single-grid layout with `min-width: 0` / `grid-template-columns: minmax(0, 1fr)`; mobile `.app` uses scrollable flow without fixed/overlapping bars.
- [-] **Native/mobile app-only checklist items (iOS `44pt`/Android `48dp` native tabs, Dynamic Type, safe-area home indicator, password/form multi-error summary, carousels)**: Not applicable to this vanilla desktop/mobile web typing application (web touch target parity satisfied via `44px` mobile rule).

