# Brainstorm: Race VS — Nitro Type WPM-Zone Bot & Matchmaking Refactor

## Goals
1. Replace frame-rate-dependent fixed-timestamp bot pacing in Race VS with the deterministic/organic **Nitro Type WPM-Zone** character-by-character engine (`src/utils/nitroTypeEngine.ts`) driven by a single delta-time-clamped `requestAnimationFrame` loop.
2. Add **matchmaking WPM calculation**: rolling average of last 10 races for signed-in users (`cloudResults` from Supabase via `AuthContext`) and last 1 race (defaulting to `40 WPM` on Race 1) for Guests, with immediate anti-sandbagging snap (`latest - priorAvg >= 40`).
3. Lock lobby & **4 bots** (5-car track: `YOU` + `Apex Bot`, `Turbo Bot`, `Clutch Bot`, `Rookie Bot`) to the player's resolved `WpmZone` (`NITRO_WPM_ZONES`, `1-10` up to `270+ WPM`) with zero mid-race rubber-banding.
4. Display `Zone: <label>` above the race track in `.start-bar-left` (and setup status if desired), scale Words/Code passages cleanly toward `~30s` duration (`getNitroTargetPassageChars`, clamped `90..480` chars), remove CSS `transition` on animated car position (`left`/`transform`), use shared `0..100%` `(correctChars / passage.length) * 100` progress scaling, and rank strictly by `finishTimeMs` ascending.
5. Push changes to GitHub `main` and verify/deploy production on Vercel via `vercel-plugin_vercel` MCP (`prj_jhpPQszSbvfAzkn1qhFmSBW2D9Yd`).

## Constraints & Risks
- Preserve Obsidian Dark and Aveno Light themes, zero modifications in `src/components/liquid-glass/`.
- Keep `Test 10` `1280x720` no-scroll constraint (`scrollHeight <= innerHeight`): fit 5 compact lanes (`min-height: 44px`, `24px` cars) without vertical overflow.
- Preserve multiplayer room sync (`BroadcastChannel` / WebSocket), Lethal crash handling, Anti-Cheat evaluation, Ban / `lbOptOut` sandbox mode, and existing `/race` controls.
- Avoid duplicating algorithm code across TS and JS: expose `src/utils/nitroTypeEngine.ts` on `window.TyperoNitroEngine` in `pageRuntime('race')` so Vite-built `/race` executes the single TypeScript implementation directly.

## Acceptance Criteria
1. Vitest unit tests (`tests/race/nitroTypeEngine.test.ts`) verify all `NITRO_WPM_ZONES`, matchmaking rolling avg / guest 1-race / anti-sandbagging snap, passage scaling (`90..480`), 4-bot spread within zone, `dt` clamping, reaction delay (`0.25s–0.55s`), typo stalls (`140ms–280ms`), and `finishTimeMs` sorting.
2. `npx tsc --noEmit`, `npm run build`, `npx vitest run`, and all 16 Playwright tests (`npm test`) pass cleanly in Obsidian Dark & Aveno Light with zero CSS position transition lag on active `.lane-motion` / `.lane-car`.
3. Changes committed & pushed to GitHub `main` and deployed cleanly to Vercel (`READY` on `typerox.vercel.app`).
