# Finish Summary — Ngram Type (`/learn/ngram`) & Read Ahead Mode (`Type`)

## Implemented Changes
- **`/learn` & `/learn/ngram`**: Updated `.course-features` to a 3-column grid featuring the `Ngram Type` card, converted `.tmp/ngram-type-master/ngrams/*` datasets into `src/data/ngrams.ts`, configured `/learn/ngram` routing, and built `src/pages/NgramTypePage.tsx` in Obsidian Dark and Aveno Light with unmodified Liquid Glass controls.
- **`Type` Read Ahead Mode**: Added `readAhead` and `readAheadLead` (`1–5`, default `2`) under `Appearance` settings & `Esc` Command Palette (`src/lib/typingPreferences.ts`, `src/components/monkey/TypingSettings.tsx`), and implemented single-line horizontal tape translation, dimmed past error visibility, opaque multi-word active mask with `#ff375f` edge, bright upcoming text, and `READ AHEAD · Lead: N` badge in `src/pages/MonkeyTypePage.tsx` & `src/styles.css`.
- **QA & Config Verification**: Updated `qa/react-redesign.spec.ts` to 15 Playwright specs covering Ngram Type and Read Ahead end-to-end across Obsidian, Aveno, and `375x812` mobile viewports; confirmed `.gitignore`, `.vercelignore`, and `vercel.json`.

## Verification Commands & Observed Results
- `git status --short src/components/liquid-glass/`: clean (no changes).
- `npx tsc --noEmit && npm run build`: exited `0` (`✓ built in 6.61s`).
- `npm test`: `15 passed (3.4m)`.
- `npx vercel whoami`: `Logged out.` (checked before running production CLI deploy).
