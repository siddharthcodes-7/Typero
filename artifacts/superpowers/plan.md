# Implementation Plan — Phosphor Liquid Glass Onboarding Gate

1. **Create `files/welcome.html`**
   - Port the Phosphor HalftoneHands canvas engine, `@ybouane/liquidglass` Frosted Liquid Glass initializer (`.glass-fallback` backup), `JetBrains Mono` font setup, and CSS layout directly from the supplied Phosphor template.
   - Replace admin passkey form with `TYPERO // ACCESS`, `TYPERO-01`, `#username-input` (`> ENTER YOUR USERNAME`, `maxlength="24"`), single circular submit button `#submit-user`, and live status line `#status-line`.
   - Remove `#toggle-vis`, `#granted-view`, `ADMIN_PASSKEY`, and `#lock-btn`.
   - Add `<head>` synchronous redirect guard skipping `welcome.html` if `typero.username` is already saved (unless `?edit=1`).

2. **Add Synchronous First-Visit Guards (`files/index.html`, `files/hand-gesture.html`)**
   - Insert `<script>` inside `<head>` next to the theme pre-paint script redirecting to `./welcome.html` (or `./welcome.html?next=hand-gesture.html`) before first paint when `typero.username` is missing.

3. **Add Subtle Header `@username` Badge (`files/index.html`, `files/hand-gesture.html`, `files/style.css`, `files/ui.js`, `files/hand-gesture.js`)**
   - Add `<a class="user-badge" id="typeroUserBadge" ... hidden></a>` inside `<header class="bar">` in both HTML entry points.
   - Add shared theme-aware `.user-badge` rules in `files/style.css` (`--panel`, `--line`, `--ink-2`, `--font-code`, square corners on `Abyss`, responsive truncation on mobile).
   - Populate `#typeroUserBadge.textContent` safely from `localStorage` (and sync on `storage` events) in `ui.js` and `hand-gesture.js`.

4. **Verification**
   - Run `node --check` on JS edits and HTML/CSS syntax sanity checks.
   - Run live browser QA via headless Playwright (`http://127.0.0.1:4173`):
     - Clear `localStorage` → open `index.html` → verify zero-flash redirect to `welcome.html`, canvas/WebGL/CSS visual match, zero console/page errors.
     - Test invalid submissions (`""`, `"a"`, `"bad name!"`) → card shakes + red status error.
     - Test valid submit (`"surya"`) → green status + fade out + same-tab navigation to `index.html` with `@surya` in header.
     - Reload `index.html` and navigate to `hand-gesture.html` → gate is skipped; `@surya` renders cleanly across `Noir`, `Abyss`, and `Paper` (and `?edit=1` badge edit + `?next=hand-gesture.html` guard work cleanly).
