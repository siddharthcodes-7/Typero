# Brainstorm — Ngram Type (`/learn/ngram`) & Read Ahead Mode (`Type`)

## Goals
1. Expand `/learn` top hero row from 2 to 3 balanced Bento cards by adding an `Ngram Type` card linking to `/learn/ngram`.
2. Build `src/pages/NgramTypePage.tsx` powered by extracted TypeScript datasets (`src/data/ngrams.ts`) styled in Typero's Obsidian Dark & Aveno Light aesthetic using unmodified `src/components/liquid-glass/` controls (`GlassTabs`, `GlassButton`, `Switch`, `GlassModal`).
3. Add `Read Ahead` (`Switch`) and `Read Ahead Lead` (`RangeSlider`, `1–5` words, default `2`) to `Type` settings & `Esc` Command Palette, implementing a single-line horizontal tape with dimmed typed words, solid opaque active mask (`N` words with `#ff375f` leading edge), and bright upcoming words.
4. Keep `.tmp/` excluded via `.gitignore` / `.vercelignore`, pass `tsc` + `vite build` + Playwright QA, commit/push to `main`, and deploy to Vercel production.

## Constraints & Design Decisions
- **Liquid Glass Layer Discipline (`apple-design` / `liquid-glass.md`):** Keep `GlassTabs`, `Switch`, `RangeSlider`, `GlassButton`, and `GlassModal` strictly on functional interactive layers; keep content prompts (`BentoPanel` / typing stage) crisp high-contrast surfaces with >=4.5:1 contrast.
- **Zero Edits to `src/components/liquid-glass/`:** Style strictly via props, wrapper `className`, and CSS custom properties.
- **SPA Routing Parity:** Add `'/learn/ngram'` to `vite.config.ts` entryPoints and `src/lib/runtime.ts` while keeping `vercel.json` catch-all rewrite intact.
- **Non-destructive Read Ahead Toggle:** Computing `effectiveTape` dynamically in `MonkeyTypePage.tsx` lets users toggle Read Ahead without clobbering their saved `tapeMode` or `showAllLines` preferences.
- **Existing Test Impact:** `qa/react-redesign.spec.ts` asserts `.course-features > section` count `2`; update to `3` alongside comprehensive new Playwright specs for `/learn/ngram` and `Read Ahead` mode.
