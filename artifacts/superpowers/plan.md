# Implementation Plan — Ngram Type & Read Ahead Mode

## Step 1: Ngram Datasets (`src/data/ngrams.ts`)
- Parse `.tmp/ngram-type-master/ngrams/{bigrams,trigrams,tetragrams,words}.js` into `BIGRAMS`, `TRIGRAMS`, `TETRAGRAMS`, and `NGRAM_WORDS` typed exports plus deterministic/random phrase generator `generateNgramLessons`.

## Step 2: `/learn` 3-Column Hero & `/learn/ngram` Route
- Update `vite.config.ts`, `src/lib/runtime.ts`, `src/main.tsx`, `src/App.tsx`, and `src/components/layout/AppShell.tsx` for `'ngram'` route (`Learn` highlighted in navbar).
- Update `src/components/learn/CourseHub.tsx` and `src/styles.css` so `.course-features` displays 3 balanced cards (`Active Course`, `Your Problem Keys`, `Ngram Type` with `Start Ngram →`).
- Build `src/pages/NgramTypePage.tsx` and `.ngram-*` styles in `src/styles.css` covering Obsidian & Aveno themes, mobile fit, Web Audio feedback (`src/lib/typeAudio.ts`), Custom Ngrams `GlassModal`, Combination/Repetition/WPM/Accuracy controls, direct typing stage with `#ff375f` caret, pass/fail thresholds, and live stats footer.

## Step 3: `Type` Read Ahead Mode
- Add `readAhead` toggle and `readAheadLead` range (`1–5`, default `2`) under `Appearance` in `src/lib/typingPreferences.ts`, automatically wiring into `TypingSettings` and `TypeCommandPalette` (`TypingSettings.tsx`).
- Update `src/pages/MonkeyTypePage.tsx` and `src/styles.css` to render a single-line horizontal tape when `readAhead` is active, track dimmed past words (`data-zone="past"`), measure & render an opaque `.monkey-read-ahead-mask` box spanning `readAheadLead` active words with a `#ff375f` vertical leading caret edge, render bright upcoming words (`data-zone="ahead"`), and show a compact `READ AHEAD · Lead: N` inline bar.

## Step 4: Verification, Review & Deploy
- Update existing `/learn` card count assertion (`2` -> `3`) and add Playwright tests for `/learn/ngram` and `Read Ahead` in `qa/react-redesign.spec.ts`.
- Run `npx tsc --noEmit`, `npm run build`, and `npm test`; inspect captured screenshots.
- Verify `.gitignore`, `.vercelignore`, and `vercel.json`; commit and push to `origin/main`; deploy via `npx vercel deploy --prod`.
