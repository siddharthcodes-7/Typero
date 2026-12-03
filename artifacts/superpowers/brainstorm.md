### Goal
- Upgrade `leettype` ([files/index.html](file:///c:/ALL%20app/typing/files/index.html), [files/style.css](file:///c:/ALL%20app/typing/files/style.css), [files/script.js](file:///c:/ALL%20app/typing/files/script.js)) with a Monkeytype-inspired **Mode Bar** (`time`, `lines`, `snippet`), dynamic sub-options + `localStorage` persistence, a themed **Custom Value Modal**, multi-snippet buffered code generation with infinite append for `time`, countdown/line-progress telemetry, bounded auto-scrolling `#code` stage, and results config badges—preserving both **AMOLED Black** and **Liquid Glass** themes.

### Constraints
- Keep zero-build vanilla HTML/CSS/JS compatibility (`index.html`, `style.css`, `script.js` only).
- Preserve zero-latency typing, auto-indentation (`skipIndent`), `Backspace` indentation undo, `Esc` restart, and WPM/Accuracy/Missed-Symbols accuracy.
- Style all new Mode Bar pills and Custom Modal overlays strictly via the existing dual-theme CSS variables (`data-theme="amoled"` and `"liquid-glass"`).
- Suspend the global typing `keydown` engine while the Custom Modal is open so typing numbers/shorthand never hits `#code`.

### Known context
- [files/index.html](file:///c:/ALL%20app/typing/files/index.html) currently has `.topbar` (Language + Difficulty segmented groups, Theme toggle, Restart), `#typing` (3-card `.stats`, `.editor-shell` with `.editor-header` + `#code`, `.hint`), and `#results`.
- [files/style.css](file:///c:/ALL%20app/typing/files/style.css) defines `amoled` (`#000000`, `#0a0a0c`, `#1e1e24`, `#e2b714`) and `liquid-glass` (`rgba(255,255,255,0.06)`, `blur(22px) saturate(180%)`, `#38bdf8`) design tokens.
- [files/script.js](file:///c:/ALL%20app/typing/files/script.js) holds `SNIPPETS[lang][diff]` (2 Easy + 2 Medium snippets per language, ~6–16 lines each), `reset()`, `typeChar()`, `backspace()`, `moveCursor()`, `getStats()`, and `finish()`.

### Risks
- **Countdown precision vs WPM:** Coarse `setInterval` ticks can overshoot `targetSeconds`; mitigated by scheduling exact expiration / clamping elapsed seconds in `getStats()` so `time` mode finishes cleanly at `0.0s` with exact WPM.
- **Buffer exhaustion in fast `time` runs:** Solved by checking remaining lines ahead of `st.pos` and appending shuffled snippets via `DocumentFragment` when <= 5 lines remain without resetting cursor or timer.
- **Cursor alignment inside scrollable `#code`:** Because `#cursor` is `position: absolute` inside `#code` (`position: relative`), `offsetLeft`/`offsetTop` remain content-relative; updating `codeEl.scrollTop` keeps the active line visible without shifting caret coordinates.
- **Modal keyboard leakage & focus restoration:** Global `keydown` must short-circuit whenever the modal is open, `Esc` / backdrop click / `Cancel` must leave any active typing run intact, and closing must restore focus/blur cleanly.

### Options (2-4)
1. **Integrated Mode Bar in `#typing` + Native Accessible Dialog Overlay + Live `DocumentFragment` Append (Recommended)**
   - **Summary:** Place `.mode-bar` at the top of `#typing` (below `.topbar`, directly above telemetry/editor), render dynamic sub-options + active snippet badge in `#mode-sub`, use a styled modal overlay (`#custom-modal`) with `<form>` + `#custom-input` supporting seconds/shorthand (`1m30s`) and line counts (`1–200`), and track `st.mode`, `st.target`, `st.totalLines` in `script.js` with `codeEl.scrollTop` tracking.
   - **Pros / cons:** Clean visual hierarchy matching Monkeytype, zero clutter on `#results`, smooth infinite append without re-rendering existing typed `<span>`s. Minor consideration: switching modes resets the active run (as expected).
   - **Complexity / risk:** Medium / Low.

2. **Put Mode Bar inside `.topbar`**
   - **Summary:** Cram mode pills and sub-options into `.topbar`.
   - **Pros / cons:** Always visible, but severely crowds `.topbar` on desktop and mobile alongside Language, Difficulty, Theme Toggle, and Restart.
   - **Complexity / risk:** Low / High (responsive overflow/crowding).

### Recommendation
- **Pick Option 1.** Putting `.mode-bar` directly above telemetry/editor inside `#typing` mirrors Monkeytype's focused layout, keeps `.topbar` uncluttered on desktop and mobile, and cleanly supports both `amoled` and `liquid-glass` surfaces.

### Acceptance criteria
- Mode Bar supports `time` (`15`, `30`, `60`, `120`, `Custom`), `lines` (`5`, `10`, `15`, `25`, `Custom`), and `snippet` (active title + difficulty), persisted in `localStorage`.
- Clicking any mode/preset calls `.blur()`, saves state, and resets cleanly.
- Custom Modal opens centered in the active theme, auto-focuses input, validates `5–3600s` (including `1m30s` shorthand) and `1–200` lines, applies on `Enter`/`Apply`, cancels cleanly on `Esc`/Cancel/backdrop without leaking keystrokes or breaking typing state.
- `time` mode starts countdown on first keystroke, appends shuffled snippets dynamically when within 5 lines of end, and finishes at `0.0s`.
- `lines` mode generates exact `N` lines across shuffled snippets, displays live `X / N` lines progress, and finishes on the final character of line `N`.
- `#code` bounds height (~10–12 lines) and smoothly scrolls to track the cursor across long runs in both `amoled` and `liquid-glass` themes.
- Results screen displays the test config badge (e.g., `Python • time 30s`, `C++ • lines 15`) alongside accurate Net/Raw WPM, Accuracy, Time, and Missed Symbols.
