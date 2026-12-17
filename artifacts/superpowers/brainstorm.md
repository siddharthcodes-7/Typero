# Brainstorm — Type Stage Width, Borderless Canvas, Centered Tape & Read Ahead Fixes

## Goals
1. Strip all borders, outlines, rings, shadows, and card fills around `.monkey-viewport-wrap` across Normal, Tape, and Read Ahead modes (including `:focus-visible`).
2. Expand `.monkey-page` to `w-[92vw] max-w-[1280px] mx-auto`, raise default `fontSize` to `32px`, use `line-height: 1.65`, and `column-gap: 0.55em` so 7–9 words fit per line across 3 clean lines on desktop.
3. Center Tape Mode and Read Ahead Mode horizontally at `tapeMargin` (default `50%`), translating right-to-left seamlessly with signed transform offsets and soft `12% / 88%` horizontal CSS edge fades.
4. Keep Word 1 uncovered (`wordIndex === 0`) in Read Ahead Mode; begin masking on Word 2 (`wordIndex >= 1`) with a flat, minimal rectangular mask (`1.15em` tall, `3px` radius, `px-1`, `2px #ff375f` flush vertical bar).
