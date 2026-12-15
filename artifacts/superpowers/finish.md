# Finish Report: `{T}` Logo Removal, `Type` Caret Tracking & Username Input Fixes

## Changes Implemented
- [AppShell.tsx](file:///c:/ALL%20app/typing/src/components/layout/AppShell.tsx), [welcome.html](file:///c:/ALL%20app/typing/files/welcome.html), [sidebar.js](file:///c:/ALL%20app/typing/files/js/sidebar.js): removed `{T}` image badge beside `typero` wordmark while keeping favicons in `index.html` / `public/t-logo/` untouched.
- [MonkeyTypePage.tsx](file:///c:/ALL%20app/typing/src/pages/MonkeyTypePage.tsx) & [styles.css](file:///c:/ALL%20app/typing/src/styles.css): replaced `offsetLeft` caret math with `getBoundingClientRect()` relative to `wordsContainerRef` (`position: relative`), updated in `useLayoutEffect`, `ResizeObserver`, and `document.fonts.ready` (`60ms ease-out` transition, `.65em` word gap, `max 12` extra letters).
- [UsernameGate.tsx](file:///c:/ALL%20app/typing/src/components/account/UsernameGate.tsx) & [styles.css](file:///c:/ALL%20app/typing/src/styles.css): replaced `GlassInput` with a native controlled `<input type="text">` inside `.username-field`, stripping spaces/disallowed characters immediately (`[^a-zA-Z0-9._-]`, max 24 chars), setting explicit text/caret/autofill styles, and keeping Liquid Glass on `Save username` / `Enter Typero` and `Cancel`.
- Audited and guarded global `keydown` handlers for `INPUT | TEXTAREA | SELECT | isContentEditable` in [MonkeyTypePage.tsx](file:///c:/ALL%20app/typing/src/pages/MonkeyTypePage.tsx), [script.js](file:///c:/ALL%20app/typing/files/script.js), [hand-gesture.js](file:///c:/ALL%20app/typing/files/hand-gesture.js), and [race-vs.js](file:///c:/ALL%20app/typing/files/race-vs.js).

## Verification
- `npx tsc --noEmit`: passed (`exit 0`).
- `npm run build` (`vite build`): passed (`✓ built in 629ms`).
- `npm test` (`playwright test`): **6 passed (1.3m)** across `qa/react-redesign.spec.ts`, verifying wordmark text only (`0` icons/SVGs), extra-letter caret tracking & spacing drift `<= 2.5px` across words 1–3, instant native username typing & space stripping, username editing & saving to navbar `@sid_updated`, and Obsidian + Aveno rendering via screenshots.
- `git status --short src/components/liquid-glass/`: clean/untouched (`?? src/components/liquid-glass/` only).
