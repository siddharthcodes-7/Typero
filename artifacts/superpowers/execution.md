# Execution Log — Ngram Type (`/learn/ngram`) & Read Ahead Mode (`Type`)

## Completed Steps
1. **Dataset Extraction (`src/data/ngrams.ts`)**
   - Converted `.tmp/ngram-type-master/ngrams/{bigrams,trigrams,tetragrams,words}.js` into typed exports `BIGRAMS`, `TRIGRAMS`, `TETRAGRAMS`, `NGRAM_WORDS` (200 entries each), plus `generateNgramLessons`.
   - Verified zero imports from `.tmp/` in `src/`, and confirmed `.tmp/`, `.vercel/`, `node_modules/`, `dist/`, `.env*` are ignored in both `.gitignore` and `.vercelignore`.

2. **`/learn` 3-Column Hero & `/learn/ngram` Route**
   - Expanded `.course-features` in `src/components/learn/CourseHub.tsx` and `src/styles.css` to a 3-column desktop grid (`Active Course`, `Your Problem Keys`, `Ngram Type` card with `Start Ngram →`).
   - Added `'ngram'` route support in `vite.config.ts`, `src/lib/runtime.ts`, `src/main.tsx`, `src/components/layout/AppShell.tsx` (keeping `Learn` highlighted), and `src/App.tsx`.
   - Built `src/pages/NgramTypePage.tsx` with `« Back to Learn`, tabular session timer, Web Audio `Sound` `Switch`, `Source` (`Bigrams` | `Trigrams` | `Tetragrams` | `Words` | `Custom` with `GlassModal`), `Scope` (`Top 50..200`), `Combination`/`Repetition`/`WPM`/`Accuracy (%)` controls, direct-typing monospace prompt with `#ff375f` caret, pass/fail threshold banner & pulse, and `WPM` / `Accuracy` / `Average WPM` footer.

3. **`Type` Read Ahead Mode**
   - Added `readAhead` (`Switch`) and `readAheadLead` (`RangeSlider`, `1–5`, default `2`) under `Appearance` in `src/lib/typingPreferences.ts` and formatted singular/plural label in `src/components/monkey/TypingSettings.tsx`, exposing both inside Typing Settings and the `Esc` Command Palette.
   - Updated `src/pages/MonkeyTypePage.tsx` and `src/styles.css` to force a single-line horizontal tape when active, render dimmed `past` words with mistyped `#f7768e`/`var(--accent-error)` highlights, conceal `readAheadLead` active words under `.monkey-read-ahead-mask` (`var(--bg-elevated)`, hairline border, `#ff375f` left vertical bar), render crisp bright `ahead` words, and display the `READ AHEAD · Lead: N` inline status pill.

4. **Verification Results (Post-Final-Edit)**
   - `git status --short src/components/liquid-glass/`: clean (no changes inside `src/components/liquid-glass/`).
   - `npx tsc --noEmit && npm run build`: exited `0` (`✓ built in 6.61s`, Vite v8.4.3).
   - `npm test` (all 15 specs in `qa/react-redesign.spec.ts`): `15 passed (3.4m)`.
