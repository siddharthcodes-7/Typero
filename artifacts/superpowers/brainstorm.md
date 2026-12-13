# Brainstorm — First-Time Phosphor Liquid Glass Username Gate

## Goals
- Show first-time Typero visitors (`!localStorage.getItem("typero.username")`) an immediate, flash-free full-screen onboarding gate (`files/welcome.html`) using the Phosphor Frosted Liquid Glass + HalftoneHands Canvas visual aesthetic.
- Validate usernames cleanly (`2–24` chars, `[a-zA-Z0-9._-]`, optional leading `@` stripped), persist to `typero.username`, and transition smoothly in the same tab to `index.html` (or `hand-gesture.html` when requested via `?next=`).
- Never re-show the gate on returning visits or reloads unless explicitly navigated with `?edit=1`.
- Display `@username` subtly in the navbar across `index.html` and `hand-gesture.html` (`Noir`, `Abyss`, `Paper`) linking to `./welcome.html?edit=1`.

## Constraints & Risks
- Zero flash of main typing UI before redirect: synchronous `<script>` redirect in `<head>` of both `files/index.html` and `files/hand-gesture.html`.
- No open redirect via `?next=`: strict allowlist (`hand-gesture.html`, `./hand-gesture.html`) defaulting to `./index.html`.
- No redirect loop if `localStorage` throws (`try/catch`).
- Zero XSS risk: always set `#typeroUserBadge.textContent` rather than `innerHTML`.
- Liquid Glass WebGL canvas relies on CORS-safe canvas content and `@ybouane/liquidglass` ESM; retain `.glass-fallback` CSS `backdrop-filter` so headless/fallback browsers remain sharp and accessible.
