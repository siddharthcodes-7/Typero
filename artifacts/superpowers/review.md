# Code Review Pass: Logo Removal, Caret Tracking & Username Input Fixes

## Findings by Severity

### Blocker
- None.

### Major (Fixed & Verified)
1. **Doubled horizontal caret offset on words 2+ (`Type` mode)**:
   - *Cause*: `.monkey-word` did not establish a positioning context, so adding `wordEl.offsetLeft + charEl.offsetLeft` double-counted `wordEl.offsetLeft` relative to `.monkey-words-inner`.
   - *Fix*: Replaced all `offsetLeft` caret calculations in `src/pages/MonkeyTypePage.tsx` with `getBoundingClientRect()` measured relative to a single `wordsContainerRef` (`position: relative`), dynamically matching target char `left` (`typed.length < word.length`) or last rendered char `right` (`typed.length >= word.length`), syncing in `useLayoutEffect`, `ResizeObserver`, and `document.fonts.ready` with a `60ms ease-out` transition and `margin-right: .65em` word spacing (`max 12` extra letters).
2. **Chromium/Brave compositing hiding typed characters inside `GlassInput` (`UsernameGate.tsx`)**:
   - *Cause*: Wrapping `#username-input` in WebGL2 `<GlassInput>` hid keystrokes visually until repaint/Space and did not filter disallowed spaces/characters live.
   - *Fix*: Replaced `<GlassInput>` with a clean native `<input type="text">` inside plain `.username-field` (`bg: var(--bg-surface)`), enforcing explicit `color`, `-webkit-text-fill-color`, `caret-color`, `opacity: 1`, `autoComplete="off"`, `autoCorrect="off"`, `autoCapitalize="off"`, `spellCheck={false}`, `:-webkit-autofill` rules, live stripping via `.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24)`, and keeping Liquid Glass strictly on `Save username` (`Enter Typero`) and `Cancel`.
3. **Unintended `{T}` logo image beside `typero` text**:
   - *Fix*: Removed `<img>` from `Brand()` in `src/components/layout/AppShell.tsx` (used in both navbar and onboarding) and legacy headers (`files/welcome.html`, `files/js/sidebar.js`) and cleaned `.wordmark img` from `src/styles.css`, leaving `index.html` favicons and `public/t-logo/` untouched.
4. **Incomplete `document.activeElement` guards on global `keydown` listeners**:
   - *Fix*: Added `document.activeElement` + `event.target` `INPUT | TEXTAREA | SELECT | isContentEditable` early-return checks across `src/pages/MonkeyTypePage.tsx`, `files/script.js`, `files/hand-gesture.js`, and `files/race-vs.js`.

### Minor / Nit
- No files inside `src/components/liquid-glass/` were modified.
