# Implementation Plan: Google Login, Supabase Cloud Sync & Server-Side Anti-Cheat

1. **Dependencies & Env**:
   - Installed `@supabase/supabase-js`.
   - Updated `.gitignore` (`!.env.example`), created `.env.example`, and kept `.env*`/`.tmp/` excluded in `.gitignore` & `.vercelignore`.
   - Create `src/lib/supabase.ts` with safe env validation and `null` Guest fallback when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are absent.
2. **Schema & Backend (`supabase/schema.sql`, `api/submit-result.ts`, `api/account.ts`)**:
   - Create `supabase/schema.sql` (`profiles`, `typing_results`, `blocklist`, strict RLS policies & profile moderation protection trigger).
   - Upgrade `api/submit-result.ts` & `api/account.ts` to query `profiles`, `typing_results`, and `blocklist` via `@supabase/supabase-js` + `SUPABASE_SERVICE_ROLE_KEY`, enforce `403`/`422` anti-cheat escalation, recompute metrics server-side, calculate `is_pb`, and return `{ ok: true, result }`.
3. **Auth Context & Sync (`src/context/AuthContext.tsx`, `src/App.tsx`, typing & profile hooks)**:
   - Implement `AuthProvider` / `useAuth` handling `signInWithGoogle`, `signOut`, first-login Guest-to-Cloud merge + `"Signed in with Google — progress synced."` toast, debounced sync (`settings`, `learn_progress`, `garage`, `lb_opt_out`), `typing_results` query for `/profile`, and `/api/submit-result` helper.
4. **Liquid Glass UI (`AppShell.tsx`, `CloudSyncModal.tsx`, `ProfilePage.tsx`, `profileStats.ts`, `ProfileHero.tsx`, `src/styles.css`)**:
   - Add `"Continue with Google"` (with Google `G` SVG) and sync note when signed out; show `"Cloud Synced"` status, Google avatar / `@username`, `Leaderboard Opt-Out` switch, and `"Sign Out"` when signed in; show avatar in navbar `@username` pill; merge `cloudResults` into `buildProfileSnapshot`.
5. **Verification & Deployment**:
   - Update `tests/anticheat/banSystem.test.ts` and `qa/react-redesign.spec.ts` (including Guest fallback without `.env` and Account UI checks).
   - Run `npx tsc --noEmit`, `npm run build`, `npx vitest run`, and `npm test`; inspect screenshots; verify `.env*` & `.tmp/` ignores; commit, push, and deploy via Vercel.
