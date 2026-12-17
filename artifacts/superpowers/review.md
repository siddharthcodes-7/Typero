# Code & QA Review — Ngram Type (`/learn/ngram`) & Read Ahead Mode (`Type`)

## Scope Reviewed
- `src/data/ngrams.ts`, `src/pages/NgramTypePage.tsx`, `src/components/learn/CourseHub.tsx`
- `src/lib/typingPreferences.ts`, `src/components/monkey/TypingSettings.tsx`, `src/pages/MonkeyTypePage.tsx`
- `vite.config.ts`, `src/lib/runtime.ts`, `src/main.tsx`, `src/App.tsx`, `src/components/layout/AppShell.tsx`, `src/styles.css`
- `qa/react-redesign.spec.ts` (`15` Playwright specs)
- Screenshots inspected: `03_learn_course_dark.png`, `04_learn_course_light.png`, `19_ngram_dark.png`, `20_ngram_light.png`, `21_read_ahead_dark.png`, `22_read_ahead_light.png`

## Findings by Severity

### Blocker
None.

### Major
None.

### Minor
1. **Uncommitted pre-existing workspace changes staged together on `git add .`**
   - The working tree already contained modified/untracked files from preceding work (`ProfilePage`, telemetry hooks, MonkeyType word lists) before adding Ngram Type and Read Ahead; all changes were verified together under `tsc`, `npm run build`, and `npm test` before committing.

### Nit
1. **Fast automated typing beats high numeric WPM caps in headless Chromium (`NgramTypePage.tsx`)**
   - Playwright's synthetic `keyboard.type` submits short 6-chunk bigrams at ~500+ WPM, so automated threshold-miss verification relies on `accuracy < 100%` rather than a wall-clock slow-typing test; manual slow typing below `minWpm` also triggers the miss banner via `wpm < settings.minWpm`.
2. **Read Ahead vertical line height**
   - When `showAllLines` or custom `tapeMode` was previously set, enabling `readAhead` overrides layout non-destructively via `effectiveTape` and restores prior settings cleanly when toggled off.
