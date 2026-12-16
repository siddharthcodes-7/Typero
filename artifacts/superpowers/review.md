# Code Review Pass: Big, Bold `Learn` Typing Stage & Open Access

## Findings by Severity

### Blocker
- None.

### Major (Resolved During Implementation & QA)
1. **Unwrapped single-line drills inside `#lesson`**:
   - *Cause*: `files/hand-gesture.css` used `white-space: pre;` on `#lesson` and iterated horizontal line scroll (`scrollLeft`), which would clip large `36px–52px` drills horizontally rather than wrapping cleanly onto centered lines.
   - *Fix*: Wrapped non-space runs into `.practice-word` blocks when `!isFree` (`pre-wrap; text-align: center`) while keeping `Free Code Practice` indentation intact (`data-free="true"`), and updated `scrollToCharacter()` to vertically center active wrapped rows via `getBoundingClientRect()`.
2. **Stale button spacing inside `<GlassButton>` switcher label**:
   - *Cause*: JSX whitespace between interpolated `{taskIndex + 1}` and `/15` inserted an extra animated counter span and space in the accessibility tree (`Task 2 /15`).
   - *Fix*: Passed a single template string `` `Unit ... · Task ${taskIndex + 1}/${unit.tasks.length} ▾` ``.
3. **Inner `#lesson:focus-visible` box overlapping glyphs inside `.lesson-panel` (`04b_learn_lesson_light.png`)**:
   - *Fix*: Replaced inner focus ring with clean card-level `.lesson-panel:has(#lesson:focus-visible)` border highlight so glyphs remain unclipped inside the lesson container.

### Minor / Nit
- `course-curriculum.js` keeps all 435 tasks untouched (`3` achievements, `29` units × `15` tasks).
- No files inside `src/components/liquid-glass/` were modified.
