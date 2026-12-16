# Brainstorm: Big, Bold `Learn` Typing Stage + Open Access to Any Unit & Key

## Goals
1. **Bold, Centered Typing Stage (`/learn`)**:
   - Upgrade `#lesson` prompt typography to `clamp(2.25rem, 4vw, 3.25rem)` (`36px–52px`), `700` bold monospace, `0.08em` letter-spacing, `1.55` line-height.
   - Center prompt text vertically and horizontally inside a `min-height: 150px; max-height: 210px` box (`px-8 py-6` panel padding) so header, lesson, finger hint, controls, keyboard, and 3D hands fit above the fold on `1920×1080` without vertical scroll.
   - Smoothly keep the active wrapped row centered vertically when a drill exceeds 2–3 lines.
2. **Tactile Keystroke Feedback & Bottom Progress Bar**:
   - Active char: `#fa243c`/20% tint (`#fa243c`/12% Aveno), `#ff375f` text, `2px` glowing bottom bar, `scale(1.06)`, plus `␣` cue when space is active.
   - Correct chars: `#ffffff` with subtle bloom in Obsidian (`#18181b` in Aveno) + `110ms` `scale(1.14 -> 1)` pop.
   - Mistyped chars: glowing rose `#f7768e` (`#d94862` in Aveno) + `130ms` `±2px` micro-shake directly on the active glyph (no harsh outer border flash).
   - Untyped chars: muted contrast (`rgba(255,255,255,0.34)` Obsidian / `rgba(24,24,27,0.32)` Aveno).
   - Flush `3px` progress bar along bottom edge of `.lesson-panel` (`#fa243c -> #ff375f`) with completion pulse on final character and `prefers-reduced-motion` support.
3. **Open Access & Mid-Session Skipping**:
   - Remove all sequential locks across all 3 Achievements, 29 Units, and 435 Tasks so any unit/task is playable on a fresh profile while preserving `Completed` / `In Progress` / `Not Started` badges and progress counts.
   - Add `Skip →` button in `HandGestureLab` header (advancing cleanly to next task / next unit without marking skipped task completed) and a quick Unit/Task switcher `GlassDialog` modal.
4. **"Jump to a key" Quick-Jump Picker**:
   - Group filterable key pills (`All`, `Home Row`, `Top Row`, `Bottom Row`, `Shift/Caps`, `Numbers`, `Symbols`) above the Course Roadmap mapped cleanly to curriculum units, with fallback focused drill generation for keys without a dedicated unit (e.g. `Caps`, `Space`, `~`).

## Key Technical Choices
- Keep `#lesson` DOM mutation inside `files/hand-gesture.js` (to retain 0ms latency typing and WebGL 3D hand rig synchronization) while toggling CSS classes `.glyph`, `.typed`, `.current`, `.miss`, `[data-space="1"]`, `#lesson-progress-fill`, and `lesson.dataset.free`.
- Keep `src/components/liquid-glass/` untouched; compose `GlassDialog`, `GlassTabs`, `GlassButton`, and `GlassBadge` for the roadmap, key picker, and unit/task switcher.
