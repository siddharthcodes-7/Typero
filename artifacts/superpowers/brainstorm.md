# Brainstorm: Typero "Type" Mode (Monkeytype-Style) & "Type Practice" Rename

## Goal
Separate pure, ultra-fast English word/quote/zen/custom typing from structured code/snippet typing:
- Rename existing `Type` (`/`, heading `"Typing Test"`) to **`Type Practice`** (`/practice`, heading `"Type Practice"`), keeping Python/JS/C++/Java, Time/Lines/Snippet/Weak Keys, Auto-indent, Sounds, and Liquid Glass settings intact.
- Introduce **`Type`** (`/` and `/type`) as the new default primary workspace route backed by official open-source Monkeytype word lists and quotes.
- Navigation order: `Type` -> `Type Practice` -> `Learn` -> `Race` -> `Progress`.

## Constraints & Architecture Choices
1. **Immutable Liquid Glass**: Do not touch `src/components/liquid-glass/`. Reuse `GlassDialog`, `GlassTabs`, `GlassButton`, `GlassBadge` from outside that folder.
2. **Dataset Hygiene**: Copy only needed English language JSON files (`english`, `english_1k`, `english_5k`, `english_10k`, `english_25k`, `english_commonly_misspelled`, `english_contractions`, `english_medical`, `english_shakespearean`) and `quotes/english.json` from `.tmp/monkeytype-master/monkeytype-master/frontend/static/` into `public/data/monkeytype/` so they fetch lazily on demand (`200 OK`) with zero JS bundle bloat.
3. **Theme Fidelity**: Style exclusively in Typero's Obsidian (`#000000` canvas, `#0b0c0e` cards, `#FA243C` / `#FF375F` crimson-rose accents, `#FF5C38` coral-red errors) and Aveno (`#FAFAF9` canvas, `#FFFFFF` surface, `#F4F2EC` elevated, `#18181B` ink) design tokens—never import Monkeytype CSS.
4. **Telemetry Integration**: Record completed tests into `window.TyperoProgress.record` and `window.TyperoAnalytics` (`session`, `press`, `sample`, `finish` / telemetry storage `typero.telemetry.v1` + `typero.progress.v1`) so streaks, peak WPM, heatmaps, and `/progress` speed charts update seamlessly. Ensure `TyperoAnalytics.finish` does not break React routes even when `#typero-analytics` is not mounted (`show()` safely no-ops when `#typero-analytics` is absent).

## UX Risks & Mitigations
- **Weak-Keys & Bookmark Links**: Existing links in `CourseHub.tsx`, `files/js/analytics.js`, `welcomeDestination()`, and `getRoute()` point to `/?mode=weak-keys` or `./index.html?mode=weak-keys`. Update them to `/practice?mode=weak-keys`, AND keep `/?mode=weak-keys` routing cleanly to `'practice'` for backwards compatibility.
- **3-Line Word Overflow & Smooth Scrolling**: Measuring exact word line wrappers (`offsetTop` per word element inside a `lineHeight`-locked viewport of 3 lines) lets the viewport translate smoothly upward by 1 line row whenever the active word moves past line 2 (`lineIndex >= 2`), while positioning the `2px` `#FF375F` gliding caret accurately from the active letter's `offsetLeft`/`offsetTop` (zero layout thrash during fast typing).
- **Focus & Shortcut Handling**: Handle typing via a dedicated focusable hidden/transparent input OR window `keydown` scoped to the typing stage (preventing capture when `GlassDialog` or modal controls are open), supporting `Tab + Enter` quick restart, `Shift + Enter` finish in `zen` mode, `Backspace` / `Ctrl+Backspace` word erase, and `Esc`/`mousemove` to reveal the faded top control bar.
- **Reduced Motion**: Respect `@media (prefers-reduced-motion: reduce)` on focus fades, caret glide, and line scroll transitions.
