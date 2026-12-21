# Review Pass (`ponytail-review` + OWASP + Security)

## Findings by Severity

### Blocker
- None.

### Major
- None.

### Minor
1. **Standalone static HTML (`files/race-vs.html`) fallback**: Without Vite injecting `window.TyperoNitroEngine`, standalone `files/race-vs.js` falls back to a compact inline estimator so it does not throw, whereas Vite `/race` and `/race-vs.html` (handled via `vite.config.ts`) execute `src/utils/nitroTypeEngine.ts` directly.
2. **Signed-in Supabase matchmaking live coverage**: `window.TyperoCloudRaceWpms` wiring in `AuthContext.tsx` is verified by `tsc --noEmit` and code inspection, while local browser runs execute Guest Mode (`localStorage` last-1-race + `40 WPM` default) because Supabase env credentials are absent in `.env`.

### Nit
- Pre-existing Vite bundle size notices (`three.min` 603.44 kB, `index` 1,248.98 kB) and Rolldown `"use client"` warnings inside untouched `src/components/liquid-glass/` modules remain outside task scope.
