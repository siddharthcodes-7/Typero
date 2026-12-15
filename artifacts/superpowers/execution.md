# Execution Log: Monkeytype "Type" Mode & "Type Practice" Rename

## Completed Changes
1. **Official Monkeytype Datasets (`public/data/monkeytype/`)**
   - Copied 9 official English word list JSON files from `.tmp/monkeytype-master/monkeytype-master/frontend/static/languages/` into `public/data/monkeytype/languages/`:
     - `english.json`, `english_1k.json`, `english_5k.json`, `english_10k.json`, `english_25k.json`, `english_commonly_misspelled.json`, `english_contractions.json`, `english_medical.json`, `english_shakespearean.json`
   - Copied `quotes/english.json` into `public/data/monkeytype/quotes/english.json`.
   - Zero `.tmp/` imports inside `src/`; datasets are fetched lazily on demand from `/data/monkeytype/...`.

2. **Data Loader & Generators (`src/lib/monkeytypeData.ts`)**
   - Exported `MONKEYTYPE_LANGUAGES` catalog metadata, cached `loadLanguageWords(id)` and `loadEnglishQuotes()` fetchers, `pickQuote(data, group, excludeId)`, `generateWords({ pool, count, punctuation, numbers, previousLastWord, isFiniteSentence })`, and `parseCustomWords(text)`.

3. **Routing & Navigation Split (`Type` `/` + `Type Practice` `/practice`)**
   - `vite.config.ts`: added `'/type'` and `'/practice'` to SPA entryPoints.
   - `src/lib/runtime.ts`: added `'practice'` route, expanded `TyperoAnalytics` typed declarations, kept `/` and `/type` routed to `'type'` (and `/?mode=weak-keys` routed cleanly to `'practice'`), updated `hrefs` and `welcomeDestination()`.
   - `src/main.tsx`, `src/App.tsx`, `src/components/layout/AppShell.tsx`: updated document titles, navigation links in exact order (`Type`, `Type Practice`, `Learn`, `Race`, `Progress`), and rendered `<MonkeyTypePage />` on `'type'` and `<TypingStage />` on `'practice'`.
   - `src/components/typing/TypingStage.tsx`, `src/components/learn/CourseHub.tsx`, `src/components/account/UsernameGate.tsx`, `files/js/analytics.js`: renamed `"Typing Test"` heading on `/practice` to `"Type Practice"` and updated weak-keys redirects to `/practice?mode=weak-keys` and progress empty link to `/`.

4. **Monkeytype Typing Mode (`src/pages/MonkeyTypePage.tsx` + `src/components/monkey/*` + `src/styles.css`)**
   - Top floating frosted glass control bar with `@ punctuation`, `# numbers` (in `time` & `words`), `GlassTabs` mode selector (`time | words | quote | zen | custom` keyed by `theme`), dynamic sub-options + `GlassDialog` modals (`Test Duration`, `Custom Word Amount`, `Custom Text`), and focus-mode fade restored via mouse move, `Esc`, or `Tab`.
   - Searchable `GlassDialog` word-list picker (`english`, `english 1k`–`25k`, `english commonly misspelled`, `english contractions`, `english medical`, `english shakespearean`).
   - 3-line scrolling word stream (`50px` fixed row height, `150px` viewport), smooth `2.5px` `#FF375F` gliding caret, `#FF375F` live counter, unfocused blur state, optional live QWERTY keyboard (`typero.monkey.showKeyboard`, default `true`), `Tab + Enter` quick restart, and Bento post-test results + interactive SVG chart saved to `TyperoProgress` and `TyperoAnalytics`.

5. **E2E Verification (`qa/react-redesign.spec.ts`)**
   - Updated code typing test checks to `/practice` (`Type Practice`) and added end-to-end coverage for `/` covering all 5 modes, `@ punctuation`, `# numbers`, custom modals, `english_10k` search & load, live counter/caret/focus fade, keyboard toggle, `Tab + Enter`, post-test results, and Obsidian + Aveno themes at `1440×900`.
