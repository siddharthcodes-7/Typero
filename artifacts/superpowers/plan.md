# Implementation Plan: `Learn` Typing Stage & Open Curriculum Navigation

## Step 1: Key-to-Curriculum Mapping (`src/lib/learnKeys.ts`)
- Define row/category taxonomy (`All`, `Home Row`, `Top Row`, `Bottom Row`, `Shift/Caps`, `Numbers`, `Symbols`).
- Provide `findMatchesForKey(curriculum, keyDef)` mapping every key cleanly to matching Achievement/Unit indices and tasks (via `added` / unit examples / task text) plus `buildFocusedKeyDrill(keyDef)` generating realistic alternating-hand / anchor drills for unmapped keys (`Caps`, `Space`, `~`, etc.).

## Step 2: Open Roadmap, Badges & Key Bar (`src/components/learn/CourseHub.tsx`)
- Remove `unlocked` blocking gates (`unlocked()` -> `true` / delete gate); remove `disabled={!available}` and `'Locked'` labels.
- Add clear status badge (`Completed`, `In Progress`, `Not Started`) per unit card while keeping progress dots and attempt stats.
- Support `{ kind: 'key'; label: string; text: string; keyLabel: string }` lesson mode alongside `'course'`, `'free'`, `'weak'`.
- Render the **"Jump to a key"** Glass bar above the roadmap with row filters, clickable key pills, matched unit action / direct key-drill launcher, and highlight styling on matching unit cards.
- Add `onSkip` (`Skip →`) that moves to `task + 1` or next unit/achievement `task: 0` without mutating `typero.course.v1` completion, and `onSelectTask(achievementIdx, unit, taskIdx)` for the mid-session switcher.

## Step 3: In-Lesson Controls & Progress Bar (`src/components/learn/HandGestureLab.tsx`)
- Add `Skip →` (`GlassButton`) and `Unit / Task` switcher button opening a `GlassDialog` (`"Jump to unit or task"`) with achievement selector, unit list, and 15-task chips cleanly synced to the active unit/task.
- Add flush `3px` bottom-edge progress bar (`#lesson-progress-fill` inside `.lesson-progress-track`) on `.lesson-panel`.

## Step 4: Lesson Engine & Visual Styling (`files/hand-gesture.js`, `src/styles.css`, `files/hand-gesture.css`)
- Update `files/hand-gesture.js`:
  - Wrap word chunks cleanly when `!isFree` (`pre-wrap` centered flow) so multi-word drills wrap gracefully without mid-word breaks while `isFree` keeps code indentation.
  - Mark spaces with `dataset.space = '1'` (`␣` visual cue on `.current`).
  - Update `scrollToCharacter()` to vertically center active wrapped glyph row smoothly (`lesson.scrollTop + (glyphRect.top - lessonRect.top) - (lesson.clientHeight - glyphRect.height) / 2`).
  - Add `.miss` class cleanly to `currentGlyph` on error (`flashMiss`), update `#lesson-progress-fill` width `0% -> 100%`, and toggle `.is-complete` pulse on finish.
- Update `src/styles.css` for Obsidian (`#fa243c`/`#ff375f`/`#ffffff`/`#f7768e`) and Aveno (`#18181b`/`#d94862`) character states, `110ms` pop & `130ms` shake animations, `clamp(2.25rem, 4vw, 3.25rem)` bold `0.08em` `1.55` centered `#lesson` (`min-h: 150px; max-h: 210px`), `1920×1080` non-scrolling fit, `Jump to a key` bar, status badges, and `@media (prefers-reduced-motion: reduce)`.

## Step 5: Verification (`qa/react-redesign.spec.ts`)
- Add Playwright checks verifying `/learn` in Obsidian & Aveno:
  - Open unit access on fresh profile (jumping straight to Achievement 3 / Unit 5+ with `0` completed tasks).
  - **"Jump to a key"** row filtering + clicking keys (e.g., `E`, `;`, `Caps`) + starting drill.
  - Big bold centered typography (`36px–52px`, `font-weight: 700`), `Skip →` advancing without marking skipped task completed, mid-session Unit/Task switcher jumping cleanly, and `1920×1080` single-screen fit (`scrollHeight <= innerHeight + 2` in active lesson!).
- Run `npx tsc --noEmit`, `npm run build`, and `npm test`, inspect PNG screenshots visually, and save `execution.md`, `review.md`, `finish.md`.
