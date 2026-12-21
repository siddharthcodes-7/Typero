# Implementation Plan: Race VS Nitro Type WPM-Zone Engine

1. **Create `src/utils/nitroTypeEngine.ts` + Vitest TDD (`tests/race/nitroTypeEngine.test.ts`):**
   - Implement `WpmZone`, `NitroBot`, `NITRO_WPM_ZONES`, `getNitroMatchmakingWpm`, `getNitroWpmZone`, `getNitroTargetPassageChars`, `createNitroBots`, `stepNitroBots`, and `rankNitroRacers`.
   - Write comprehensive unit tests covering zone lookup (including boundaries `< 1`, `40`, `270+`), matchmaking (signed-in 10-race rolling avg, guest 1-race + 40 WPM default, `>= 40` anti-sandbag snap), `getNitroTargetPassageChars`, 4-bot spawn spread, `stepNitroBots` reaction delay, `dt` clamping (`0.1s`), typo stalls, and strict `finishTimeMs` ranking.
2. **Expose Engine & Signed-In History to Race Runtime (`src/lib/runtime.ts`, `src/context/AuthContext.tsx`):**
   - Attach `window.TyperoNitroEngine` in `src/lib/runtime.ts` during `pageRuntime('race')`.
   - Sync up to last 10 signed-in Supabase race WPMs (`mode === 'race'`, oldest -> newest) onto `window.TyperoCloudRaceWpms` in `AuthContext.tsx` when authenticated (`null` in Guest mode).
3. **Upgrade Race VS Track & Loop (`src/components/race/RaceArena.tsx`, `files/race-vs.js`, `files/race-vs.html`, `src/styles.css`, `files/race-vs.css`):**
   - Update `RaceArena.tsx` and `files/race-vs.html` for 5 lanes and a Zone badge (`#race-zone-badge`, e.g., `Zone: 36-40 WPM`) in `.start-bar-left` above `#race-track`.
   - Update `files/race-vs.js` to 5 lanes (`#facc15`, `#30d158`, `#e63946`, `#38bdf8`, `#a855f7`), matchmaking WPM computation (`getNitroMatchmakingWpm`), WPM-scaled Words/Code passage sizing (`getNitroTargetPassageChars`), zone badge updates, `createNitroBots` / `stepNitroBots` driven by a single `requestAnimationFrame` loop with `cancelAnimationFrame` cleanup, shared `Math.min(100, (correctChars / total) * 100)` progress, and strict `finishTimeMs` ranking.
   - Remove CSS `transition` on animated `.lane-motion` / `.lane-car` transforms/left in `files/race-vs.css` and `src/styles.css`, and adjust 5-lane spacing in `src/styles.css` so all 5 cars fit cleanly at `1280x720` in Obsidian Dark and Aveno Light.
4. **Update QA Tests (`qa/react-redesign.spec.ts`) & Verify:**
   - Update `Test 8` & `Test 10` for 5 lanes (`5` cars, `10` wheels, `/ 5` position), Zone badge assertion, zero `.lane-motion` transform transition during race, and `1280x720` viewport fit.
   - Run `npx tsc --noEmit`, `npm run build`, `npx vitest run`, and `npm test`, visually inspect track screenshots.
5. **Review, Persist Artifacts, GitHub Push & Vercel Deploy:**
   - Write `execution.md`, `review.md`, `finish.md`; commit & push to `main`; verify/trigger Vercel production deployment via `vercel-plugin_vercel` MCP and inspect live `READY` status.
