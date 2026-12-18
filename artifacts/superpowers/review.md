# Review Pass (`ponytail-review` + OWASP + Security)

## Findings by Severity

### Blocker
- None.

### Major
- None.

### Minor
1. **Vercel CLI authentication required**: `npx --yes vercel whoami` returned `Logged out. Run vercel deploy --temporary to create a temporary deployment you can claim later, or vercel login to log in.` and `gh api repos/siddharthcodes-7/Typero/deployments` showed `[]`, so `vercel deploy --prod` cannot be executed locally without user login (`vercel login`) or GitHub integration auto-deploy from `main`.
2. **Share card initial image load timing**: `files/js/share-card.js` starts loading `/t-logo/icon-192.png` on module load and draws synchronously inside `makeCard` if `logo.complete && logo.naturalWidth` (falling back to `{T}` text before load); in practice the user completes a run before opening Preview PNG, or this can remain as-is cleanly without async rewrite risk.

### Nit
- Pre-existing Vite bundle size notices (`three.min` 603.44 kB, `index` 1,245.52 kB) and Rolldown `"use client"` warnings inside untouched `src/components/liquid-glass/` modules remain outside task scope.
