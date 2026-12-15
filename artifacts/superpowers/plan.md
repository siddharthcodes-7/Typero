# Implementation Plan: "Type" (Monkeytype-Style) & "Type Practice" Rename

## Step 1: Datasets (Complete)
- Extract `english`, `english_1k`, `english_5k`, `english_10k`, `english_25k`, `english_commonly_misspelled`, `english_contractions`, `english_medical`, `english_shakespearean` JSON files and `quotes/english.json` into `public/data/monkeytype/`.

## Step 2: Monkeytype Data Loader (`src/lib/monkeytypeData.ts`)
- Export catalog of English word lists (`MONKEYTYPE_LANGUAGES`), quote groups (`all`, `short`, `medium`, `long`, `thicc`), and types (`MonkeyLanguageMeta`, `MonkeyQuote`, `WordListResult`).
- Implement `loadWordList(id)` and `loadQuotes()` with in-memory `Map` caching fetching `/data/monkeytype/...`.
- Implement `generateWords({ words, count, punctuation, numbers })`:
  - Picks unbiased random words (avoiding immediate back-to-back repeats).
  - Applies Monkeytype-style punctuation (sentence capitalization, commas, periods, `?`, `!`, semicolons, quotes, parentheses, hyphens) when `punctuation` is active.
  - Injects realistic 1–4 digit numbers naturally when `numbers` is active.
- Implement `pickQuote(quotesData, lengthGroup, excludeId)` and `buildCustomWords(text)`.

## Step 3: Routing & Navigation Rename (`Type` + `Type Practice`)
- `vite.config.ts`: add `'/type'` and `'/practice'` to `entryPoints`.
- `src/lib/runtime.ts`:
  - Expand `Route = 'type' | 'practice' | 'learn' | 'race' | 'progress' | 'welcome'`.
  - Route `/` and `/type` -> `'type'` (unless legacy `?mode=weak-keys` is set -> `'practice'`).
  - Route `/practice` -> `'practice'`.
  - Update `hrefs`: `type: '/'`, `practice: '/practice'`, etc.
  - Run legacy code runtime only on `'practice'`; `welcomeDestination()` routes `'practice'` -> `/practice` and legacy `?mode=weak-keys` -> `/practice?mode=weak-keys`.
- `src/main.tsx`, `src/App.tsx`, `src/components/layout/AppShell.tsx`:
  - Top navbar links in order: `Type`, `Type Practice`, `Learn`, `Race`, `Progress`.
  - Render `<MonkeyTypePage />` on `'type'`, `<TypingStage />` on `'practice'`.
- `src/components/typing/TypingStage.tsx`, `src/components/account/UsernameGate.tsx`, `src/components/learn/CourseHub.tsx`, `files/js/analytics.js`, `files/script.js`:
  - Change `"Typing Test"` heading on `TypingStage` to `"Type Practice"`.
  - Update weak-keys redirects/links to `/practice?mode=weak-keys` and progress empty-state link `"Start a typing test"` -> `/`.

## Step 4: `src/pages/MonkeyTypePage.tsx` & `src/styles.css`
- Centered distraction-free layout (`max-w-[1000px] mx-auto`):
  1. **Floating Frosted Glass Control Bar**: `@ punctuation`, `# numbers` (in `time` & `words`), divider, mode pills (`time | words | quote | zen | custom`), divider, dynamic sub-options (`15 | 30 | 60 | 120 | 🛠`, `10 | 25 | 50 | 100 | 🛠`, `all | short | medium | long | thicc`, `Shift + Enter to finish zen`, `change` button), plus focus-mode auto-fade (`opacity: 0` when typing, restored on mouse move or `Esc`/`Tab`).
  2. **Utility Row Above Words**: `🌐 <language>` button opening searchable `GlassDialog` word-list picker (`Search language...` + keyboard arrow/Enter support) + `Keyboard On / Off` toggle persisted in `localStorage` (`typero.monkey.showKeyboard`, default `true`) + live `#FF375F` counter (`28`, `4/100`, or word count in zen).
  3. **Custom Modals (`GlassDialog`)**: Test Duration (`seconds`, `0` = infinite), Custom Word Amount, Custom Text editor/paste.
  4. **3-Line Scrolling Word Display & Caret**: locked 3-line viewport (`overflow-hidden`), smooth row scroll past line 2, `#FF375F` `2px` gliding caret (`transition: transform 80ms ease-out`), crisp character states (muted untyped, Obsidian `#fff`/Aveno `#18181b` correct, `#FF5C38` incorrect, `#C2410C`/`#991B1B` extra), unfocused blur overlay (`"Click here or press any key to focus"`).
  5. **Optional Live QWERTY On-Screen Keyboard**: highlights next required key in subtle `#FF375F` rim/glow and flashes physical `keydown` keys.
  6. **Bottom `Tab + Enter` Quick Restart & Post-Test Bento Results**: Giant `#FF375F` WPM, Accuracy %, Raw WPM, Consistency %, Characters (`correct/incorrect/extra/missed`), Test Type, Quote Source, interactive WPM/Raw/Error SVG chart, `Next Test`, `Repeat Test`, `Copy Result`, and persistence to `TyperoProgress` & `TyperoAnalytics`.

## Step 5: Verification
- Update `qa/react-redesign.spec.ts` so code TypingStage checks run at `/practice` (`Type Practice`), plus add thorough E2E tests for `/` (`Type`) covering modes, `@ punctuation`, `# numbers`, custom modals, `🌐 english` searchable picker (`english_1k`/`5k`/`10k`), 3-line caret & scroll & focus fade, QWERTY toggle, `Tab + Enter`, post-test Bento results, `/progress` recording, and both `Obsidian` & `Aveno` themes at `1440×900` (with zero HTTP 404s or console errors).
- Run `npx tsc --noEmit`, `npm run build`, and `npm test`, inspect generated PNG screenshots with `read_file`, write `execution.md`, `review.md`, `finish.md`, confirm on disk.
