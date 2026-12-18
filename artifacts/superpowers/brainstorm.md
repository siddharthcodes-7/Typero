# Brainstorm: Optional Google Login, Cloud Progress Sync & Server-Side Anti-Cheat

## Objectives
- Add optional Google OAuth authentication via `@supabase/supabase-js` while keeping **Guest Mode (`localStorage`) as the zero-friction default** with no login wall.
- Create `supabase/schema.sql` (`profiles`, `typing_results`, `blocklist`) with strict column/table RLS and Postgres triggers blocking self-unbanning or direct `typing_results` inserts.
- Implement `AuthContext` (`src/context/AuthContext.tsx`) for Google Sign-In, clean Sign-Out back to Guest Mode, first-sign-in Guest-to-Cloud merge (settings, theme, Learn stars/tasks, Ngram settings, Garage, moderation), debounced cloud sync, and `/profile` cloud `typing_results` hydration.
- Upgrade `api/submit-result.ts` & `api/account.ts` to authenticate Supabase JWTs with `SUPABASE_SERVICE_ROLE_KEY`, verify `profiles` + `blocklist`, recompute WPM/accuracy server-side, run `validateResult`/`detectBot`, escalate strikes/bans/blocklist, compute `is_pb`, and insert verified `typing_results`.
- Style Navbar avatar badge, Account `"Continue with Google"` button + sync status + `lbOptOut` toggle + `Sign Out` cleanly in Obsidian Dark & Aveno Light Liquid Glass without editing `src/components/liquid-glass/`.

## Compatibility & Hygiene Risks
- `.gitignore` currently lists `.env*`, which would accidentally ignore `.env.example`; add `!.env.example` right after `.env*` while keeping `.env` and `.env.local` ignored in both `.gitignore` and `.vercelignore`.
- Existing Playwright Test 12 mocks `window.TYPERO_SUPABASE` and expects legacy `window.TyperoCloud` `"Sign in with GitHub"` when `window.TyperoCloud.configured` is true in that fixture; keep that legacy slot conditionally rendered when `window.TyperoCloud?.configured` alongside the primary Google Login Liquid Glass controls so zero tests regress.
