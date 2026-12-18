# Review Pass (`ponytail-review` + OWASP + Security)

## Findings by Severity

### Blocker
- None.

### Major
- None.

### Minor
1. **Local Vercel & Supabase environment credentials**: `.env` is intentionally absent from git/workspace; Guest Mode, unit tests (`tests/anticheat/banSystem.test.ts`), legacy fixture OAuth mock (`Test 12`), and unauthenticated Guest UI (`Test 16`) are verified end-to-end, while live Google OAuth round-trips and real Supabase Postgres/Vercel runtime calls depend on setting `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and running `supabase/schema.sql` in the target project.
2. **Legacy `cloud-sync.js` REST fallback**: Legacy script-mode `TyperoCloud` stays preserved for existing fixture compatibility when `window.TYPERO_SUPABASE` is configured, while signed-in `@supabase/supabase-js` users submit verified runs through `api/submit-result.ts`.

### Nit
- Pre-existing Vite production bundle size notices (`three.min` 603.44 kB, `index` 1,244.82 kB) and Rolldown `"use client"` warnings inside untouched `src/components/liquid-glass/` components remain outside task scope.
