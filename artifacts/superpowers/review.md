# Review Pass (`ponytail-review` + OWASP + Security)

## Findings by Severity

### Blocker
- None.

### Major
- None.

### Minor
1. **Vercel CLI authentication**: Local `npx --yes vercel whoami` returned `Logged out`, so `vercel deploy --prod` cannot be executed locally without `vercel login`; production updates rely on pushing to GitHub `main` (if linked to Vercel auto-deploy) or interactive login.
2. **Offline Supabase OAuth scope**: Because `.env` / `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are intentionally omitted from the repo, Test 16 validates the Guest Mode offline notice while Test 12 validates mocked OAuth plumbing; a real Google OAuth browser callback against Supabase was not run locally.

### Nit
- Pre-existing Vite bundle size notices (`three.min` 603.44 kB, `index` 1,245.53 kB) and Rolldown `"use client"` warnings inside untouched `src/components/liquid-glass/` modules remain outside task scope.
