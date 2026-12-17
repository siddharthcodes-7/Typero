# Plan — Type Stage Refinement

1. `src/lib/typingPreferences.ts`: change default `fontSize` from `30` to `32` (`2rem`).
2. `src/pages/MonkeyTypePage.tsx`:
   - Set `--monkey-line-height` to `Math.round(fontSize * 1.65)`.
   - Replace unsigned clamped tape scroll with signed `viewportWidth * anchorRatio - tapeTarget`, anchoring `readAheadActive` at `0.5` (`50%`) and keeping initial reset instant (`is-instant`).
   - Only enable Read Ahead masking when `wordIndex >= 1` (`readAheadMaskActive`); leave Word 1 completely visible on `wordIndex === 0` with standard `.monkey-caret`.
   - Use `px-1` (`±4px`) horizontal bounds on `.monkey-read-ahead-mask`.
3. `src/styles.css`:
   - Widen `.workspace-content:has(.monkey-page)` and `.monkey-page` to `min(92vw, 1280px)`.
   - Remove `.monkey-viewport-wrap:focus-visible` outline and enforce borderless stage styling.
   - Apply `column-gap: 0.55em` and soft edge fade `mask-image` on tape viewports.
   - Restyle `.monkey-read-ahead-mask` to flat `3px` radius, `1.15em` height, `#1a1d24` (dark) / `#e4e4e7` (light), `2px #ff375f` left border, no glow/shadow.
4. `qa/react-redesign.spec.ts`: update borderless stage assertion, verify 7–9 words/line width, centered tape glide + gradient mask, uncovered Word 1 in Read Ahead, Word 2+ minimal mask, and capture Obsidian & Aveno screenshots before full `tsc` + `build` + `npm test`.
