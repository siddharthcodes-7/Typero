# Code Review — First-Time Phosphor Liquid Glass Username Gate

Scope reviewed: `files/welcome.html`, `files/index.html`, `files/hand-gesture.html`, `files/style.css`, `files/hand-gesture.css`, `files/ui.js`, `files/hand-gesture.js`.

## Findings by Severity

### Blocker
- None.

### Major
- None.

### Minor
1. **External CDN dependencies on `welcome.html`:** `@ybouane/liquidglass` ESM (`cdn.jsdelivr.net`), Google Fonts (`JetBrains Mono`), and sprite sheet (`images.higgs.ai`) load over the network. Offline or blocked environments degrade gracefully via `.glass-fallback` CSS backdrop blur, system monospace font fallback, and `createFallbackHandsSheet()`, though WebGL refraction requires online ESM access. Note also that `@ybouane/liquidglass` triggers Chromium SVG/font resource fetches while running WebGL snapshots.
2. **Untested direct first-visit route to `hand-gesture.html` in live browser:** Live headless QA began cold at `index.html` (`-> welcome.html`) and verified `?edit=1` and post-onboarding `hand-gesture.html`; the cold `?next=hand-gesture.html` round-trip (`hand-gesture.html` -> `welcome.html?next=hand-gesture.html` -> submit -> `hand-gesture.html`) was verified by code inspection rather than a second cold browser session.
3. **Lightweight client-side helper duplication:** `syncUserBadge()` (9 lines) is defined separately in `ui.js` and `hand-gesture.js` because `hand-gesture.html` does not include `ui.js`. Intentional to avoid adding an extra HTTP script request.

### Nit
1. Mobile `390x844` fit was re-verified live on `welcome.html` and `index.html` after adding `.user-badge`; `hand-gesture.html` `.bar` at `390x844` relies on its existing `flex-wrap: wrap` + `max-width: 124px` CSS rule rather than a fresh mobile capture of `hand-gesture.html`.
2. Direct `localStorage`/`page.evaluate`/`pageerror` hooks were unavailable inside the sandboxed browser facade, so redirect/DOM/CSS assertions relied on real browser navigation, DOM bounding rects, HUD console error reporting, and visual screenshot inspection.
