# Typero UI Design Notes & Codebase Audit

## 1. Phase 1 Skill Reconciliation (max 40 lines)
- **Dark OLED pattern & FAQ/Documentation landing** (`MASTER.md`): **rejected** because locked decision 5.2 requires a single focus-first typing stage (`100svh`, no landing sections/FAQ/marketing).
- **Primary `#1E293B` / Accent `#22C55E` palette & light-mode-not-recommended** (`MASTER.md`): **rejected** because locked theme palettes in 5.3/6.3 (`noir` `#ef233c`, `abyss` `#00ff88`, `paper` `#fafaf8`/`#2e6fff`) win.
- **JetBrains Mono + IBM Plex Sans pairing** (`MASTER.md`, typography): **rejected** for UI headings because locked themes specify Manrope (`noir`), Orbitron+JetBrains Mono (`abyss`), and Plus Jakarta Sans (`paper`); JetBrains Mono **adopted** for `--font-code`.
- **No emojis as structural icons / SVG icons only** (`MASTER.md`): **already covered** in Section 1 rule 5 and 6.1 markup (caret dot, SVG sparkline, semantic text labels).
- **Cursor pointer on all clickable elements** (`MASTER.md`, UX): **adopted** on `button`, theme radios (`label`), and `.btn` / `.seg` controls.
- **44px minimum touch targets on mobile** (`SKILL.md` & Section 3.2): **adopted** in `@media (max-width: 860px)` for `.seg`, `.btn-restart`, `.btn`, and `.theme-switch label`.
- **Visible keyboard focus ring & unobstructed focus** (`MASTER.md`, UX focus-visible): **already covered** via `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }` and radio `:has(input:focus-visible)` ring.
- **`prefers-reduced-motion: reduce` support** (`MASTER.md`, UX): **already covered** in Section 12 CSS + `reduced.matches` checks in `ui.js` (disables sweep, scan, pencil-write, caret glide, scroll smooth, and count-up).
- **4.5:1 UI text contrast, 3:1 large numerals/untyped code, no color-only meaning** (`MASTER.md`, UX chart): **already covered** via tuned theme tokens (verified by `qa/contrast.py`) and `#diffBadge` / `[data-status="diff"]` text labels alongside difficulty color.
- **Excessive motion limit (1-2 key elements max)** (`ux-guidelines.csv`): **already covered** by Section 5.2/5.3 (only caret glide, chrome fade, results count-up, plus one signature moment per theme).
- **Compact badge nowrap / no wrapping labels** (`ux-guidelines.csv`): **already covered** via `.seg { white-space: nowrap }` and single-line `.badge` / `.tab` header.
- **Layout-shifting hovers avoided** (`MASTER.md`): **already covered** (`color`, `background-color`, `border-color`, `box-shadow` transitions only; zero `scale`/`translate` hover shifts).
- **Custom sparkline SVG (`WPM over time`) + contextual summary facts** (`chart` / `ui.js`): **already covered** cleanly in 6.4 `results__spark` SVG with accessible `role="img"` and `<dl>` breakdown.
- **Responsive breakpoints (375px / 860px / 1620px) & zero horizontal scroll** (`MASTER.md`, UX): **already covered** in Section 11 media queries (`overflow-x` prevented, mobile `70svh` editor).
- **Glassmorphism restricted to Noir header** (Section 3.2): **already covered** via `[data-theme="noir"] .bar` backdrop blur only; no glassmorphism on cards, Abyss, or Paper.

---
