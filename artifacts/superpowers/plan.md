## Goal
Add Monkeytype-style `time` (`15`/`30`/`60`/`120`/Custom) and `lines` (`5`/`10`/`15`/`25`/Custom) modes alongside `snippet` mode to `leettype` ([files/index.html](file:///c:/ALL%20app/typing/files/index.html), [files/style.css](file:///c:/ALL%20app/typing/files/style.css), [files/script.js](file:///c:/ALL%20app/typing/files/script.js)), complete with a themed Mode Bar, Custom Value Modal, infinite code-stream buffering, bounded auto-scrolling `#code`, live progress/countdown telemetry, and Results config badges.

## Assumptions
- Default mode on fresh load (no saved `localStorage` preference) is `time` (`30`s, `lines` default `15`), persisted under `localStorage` key `leettype-mode` (wrapped in `try/catch`).
- Mode Bar sits inside `#typing` directly above `.stats` and `.editor-shell` so `.topbar` remains clean across desktop and mobile viewports.
- In `time` and `lines` modes, `buildCodeTarget` prioritizes snippets matching the selected `language` + `difficulty` first, expanding across all difficulties in that `language` if more lines are needed, shuffling without immediate back-to-back repeats when multiple snippets exist.

## Plan
1. **Add Mode Bar, Lines Stat Card, Results Config Badge & Custom Value Modal HTML**
   - Files: `files/index.html`
   - Change:
     - Add `.mode-bar` inside `#typing` with `#mode-group` (`time`, `lines`, `snippet` buttons with inline SVG icons), `.mode-divider`, and `#mode-sub` dynamic container.
     - Add a conditional 4th stat card (`#lines-stat`, `hidden` outside `lines` mode) displaying `<b id="lines-prog">0 / 15</b>` inside `.stats`.
     - Update `#results-meta` / add `#results-config` test configuration badge, and add `#custom-modal` (`role="dialog"`, `aria-modal="true"`, `#custom-form`, `#modal-title`, `#custom-input`, `#modal-help`, `#modal-error`, `#modal-cancel`, `#modal-apply`).
   - Verify: Run Python HTML check confirming unique IDs, valid modal ARIA attributes, and required controls.

2. **Style Mode Bar, 4-Card Lines Telemetry, Bounded Auto-Scroll `#code` & Custom Modal**
   - Files: `files/style.css`
   - Change:
     - Style `.mode-bar`, `.mode-divider`, `#mode-group`, `#mode-sub`, and `.mode-snippet-info` inheriting `--surface`, `--line`, `--surface-blur`, `--surface-shadow`, and `--accent` across both `amoled` and `liquid-glass` themes.
     - Support 3-column or 4-column `.stats` layout dynamically when `#lines-stat` is visible (`2x2` on `<= 640px`), and constrain `#code` height (`max-height: 24.5rem` desktop / `19.5rem` mobile, `overflow-y: auto`, smooth scrolling disabled under `prefers-reduced-motion`).
     - Style `#custom-modal` scrim, `.modal-card` (`amoled` card vs `liquid-glass` frosted surface), `#custom-input`, `#modal-error`, and modal action buttons.
   - Verify: Run CSS brace/token verification via Python ensuring zero `#8aa4ff` and valid dual-theme rules.

3. **Implement Multi-Snippet Stream Builder, Infinite Append, Countdown & Lines Progress**
   - Files: `files/script.js`
   - Change:
     - Add `buildCodeTarget(language, difficulty, mode, targetValue)` to build exact `N`-line targets (`lines` mode), ~30-line initial buffers (`time` mode), or full snippets (`snippet` mode), plus `appendCodeChunk()` using `DocumentFragment` whenever `<= 5` lines remain in `time` mode.
     - Update `reset()`, `getStats()`, `updateStats()`, `typeChar()`, `backspace()`, and `finish()` for countdown timer (`remaining` -> `0.0s` + exact expiration clamp), `X / N` lines progress, `ensureCursorVisible()` auto-scrolling inside `#code`, and `#results-config` (`Python • time 30s`, `C++ • lines 15`, etc.).
   - Verify: Syntax-check with `node --check files/script.js` and run a quick Node unit check on line generation and time-shorthand parsing helpers if extracted/testable.

4. **Wire Mode Bar Persistence, Custom Modal Parsing & Keyboard Safety**
   - Files: `files/script.js`
   - Change:
     - Add `localStorage` persistence (`leettype-mode`), dynamic `#mode-sub` rendering (`15`/`30`/`60`/`120`/`Custom` for `time`, `5`/`10`/`15`/`25`/`Custom` for `lines`, title + difficulty for `snippet`), `.blur()` on all mode/preset clicks, and `Retry` vs `Next`.
     - Implement `parseCustomValue(raw, mode)` (time `5–3600`s or `1m30s` shorthand; lines `1–200`), `openCustomModal()`, `closeCustomModal()`, focus management, and global `keydown` suspension while `#custom-modal` is open (`Esc`/Cancel/backdrop preserves active typing run).
   - Verify: Run `node --check files/script.js` and Python HTML-JS ID cross-check confirming zero missing `$("...")` targets.

5. **Run End-to-End Browser Preview Verification Across Modes, Modals & Both Themes**
   - Files: None (runtime verification only)
   - Change: Serve `c:\ALL app\typing\files` locally via `python -m http.server` and verify all checklist items in the live browser preview across `amoled` and `liquid-glass` themes at desktop (`1280x800`) and mobile (`390x844`) viewports.
   - Verify:
     - Command: `python -m http.server 4173 --bind 127.0.0.1 --directory "c:\ALL app\typing\files"` (stopped after verification).
     - Browser checks: switching `time`/`lines`/`snippet` + reload persistence; Custom Time (`10`) countdown finishing at `0.0s` with accurate WPM/Results badge; Custom Lines (`12`) exact 12-line target, live `X / 12` progress, and completion on line 12's final char; modal keyboard isolation & `Esc` cancel preserving run state; long `60s` / `25 lines` auto-scroll + `skipIndent` + `Backspace` in both `amoled` and `liquid-glass`.

## Risks & mitigations
- **Caret drift inside scrolled `#code`:** `#code` keeps `position: relative` as direct container of `#cursor` and `#text`, so `offsetTop`/`offsetLeft` remain content-relative regardless of `codeEl.scrollTop`.
- **Double-blurred glass inside `#custom-modal`:** Apply `backdrop-filter` to `.modal-card` over a subtle non-blurred dark scrim (`rgba(0, 0, 0, 0.65)`) so modal refraction works cleanly in `liquid-glass`.
- **Infinite append mid-run:** Append only new `<span>` nodes via `DocumentFragment` at the tail of `#text` without touching existing character spans, timer intervals, or `st.pos`.

## Rollback plan
- Revert [files/index.html](file:///c:/ALL%20app/typing/files/index.html), [files/style.css](file:///c:/ALL%20app/typing/files/style.css), and [files/script.js](file:///c:/ALL%20app/typing/files/script.js) to the previous dual-theme `snippet`-only state if any regression occurs.
