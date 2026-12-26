# Typero Changelog

Chronological development and verification notes for Typero.

## 2026-12-16
- Enabled direct guest access to Learn courses without login barriers. (2026-12-16 09:15:00 +0530)
- Calibrated bold unit display headings and responsive task strips for Learn Hub. (2026-12-16 11:00:00 +0530)
- Documented per-task skip actions and automatic unit wrap-up summaries. (2026-12-16 12:45:00 +0530)
- Added print stylesheet rules and completion certificates across A1-A3 tracks. (2026-12-16 14:20:00 +0530)
- Defined Speed Summary, Lifetime Telemetry, and Personal Best slot cards on /profile. (2026-12-16 15:50:00 +0530)
- Documented 365-day practice heatmap buckets and client-side CSV history export. (2026-12-16 17:00:00 +0530)

## 2026-12-17
- Specified bigram, trigram, and quadrigram scope filters with speed/accuracy gates. (2026-12-17 09:15:00 +0530)
- Documented custom token parsing and validation rules for Ngram Type dialogs. (2026-12-17 11:00:00 +0530)
- Tuned upcoming-word opacity masking and centered horizontal tape scroll tracking. (2026-12-17 12:45:00 +0530)
- Documented instant Command Palette access and keyboard navigation shortcuts in Type. (2026-12-17 14:20:00 +0530)
- Outlined keystroke dwell, spacing variance, and dual-clock drift integrity checks. (2026-12-17 15:50:00 +0530)
- Specified 24h strike escalation, hashed blocklist storage, and QMK lbOptOut toggles. (2026-12-17 17:00:00 +0530)

## 2026-12-18
- Logged graceful offline Guest Mode fallback when Supabase environment vars are omitted. (2026-12-18 09:15:00 +0530)
- Documented PostgreSQL RLS rules and /api/submit-result WPM recomputation checks. (2026-12-18 11:00:00 +0530)
- Recorded xmlns SVG parsing fix and high-contrast Aveno Light bodywork tokens. (2026-12-18 12:45:00 +0530)
- Documented Portal backdrop blur ordering and high-specificity opaque dialog panels. (2026-12-18 14:20:00 +0530)
- Updated public/t-logo and legacy HTML icon assets to the keycap {T} emblem. (2026-12-18 15:50:00 +0530)
- Confirmed 16 end-to-end Playwright specs and Vitest suites passing across both themes. (2026-12-18 17:00:00 +0530)

## 2026-12-19
- Reviewed lazy-loaded runtime chunks (three.min, gsap, race-vs) for route isolation. (2026-12-19 09:15:00 +0530)
- Verified aria-labelledby titles, native DialogBackdrop dismissal, and focus restoration. (2026-12-19 11:00:00 +0530)
- Audited --fg-primary, --accent-error, and --bg-elevated contrast ratios across pages. (2026-12-19 12:45:00 +0530)
- Documented getBoundingClientRect caret positioning and zero-drift font readiness hooks. (2026-12-19 14:20:00 +0530)
- Logged per-key latency aggregation and bigram suggestion weighting in analytics. (2026-12-19 15:50:00 +0530)
- Recorded scrollHeight <= innerHeight checks across Type, Learn, and Race views. (2026-12-19 17:00:00 +0530)

## 2026-12-20
- Logged localStorage integrity signatures to detect client-side score tampering. (2026-12-20 09:15:00 +0530)
- Documented isTrusted keydown/beforeinput guards across Type and Race VS inputs. (2026-12-20 11:00:00 +0530)
- Confirmed scaled WPM ceilings (380-450 WPM) protect high-speed legitimate typists. (2026-12-20 12:45:00 +0530)
- Verified SHA-256 handle hashing and banned account read-only sandbox restrictions. (2026-12-20 14:20:00 +0530)
- Recorded deterministic max/union merge rules for Learn units, settings, and Garage items. (2026-12-20 15:50:00 +0530)
- Confirmed /((?!api/).*) rewrite preserves serverless API endpoints alongside Vite routes. (2026-12-20 17:00:00 +0530)

## 2026-12-21
- Mapped 1-10 through 270+ WPM matchmaking brackets for balanced Race VS lobbies. (2026-12-21 09:15:00 +0530)
- Defined signed-in 10-race average vs Guest 1-race / 40 WPM baseline calculation. (2026-12-21 11:00:00 +0530)
- Specified instant bracket promotion when latest race exceeds prior average by >=40 WPM. (2026-12-21 12:45:00 +0530)
- Planned single requestAnimationFrame loop with 0.1s dt clamp and 5 chars = 1 word pacing. (2026-12-21 14:20:00 +0530)
- Defined 0.25s-0.55s reaction lag, +-10% cadence waves, and 140ms-280ms mistype stalls. (2026-12-21 15:50:00 +0530)
- Targeted ~30 second race duration across all speed zones in Words and Code modes. (2026-12-21 17:00:00 +0530)

## 2026-12-22
- Recorded pure TypeScript engine exports and 7 deterministic Vitest verification specs. (2026-12-22 09:15:00 +0530)
- Bridged Vite TS engine cleanly into legacy race-vs.js runtime via pageRuntime. (2026-12-22 11:00:00 +0530)
- Exposed oldest-to-newest cloud race WPM slice from AuthContext onto TyperoCloudRaceWpms. (2026-12-22 12:45:00 +0530)
- Expanded track grid to Player + 4 Nitro Bots with Zone badge above #race-track. (2026-12-22 14:20:00 +0530)
- Removed transform transitions on .lane-motion/.lane-car for jitter-free rAF rendering. (2026-12-22 15:50:00 +0530)
- Ordered completed racers strictly by finishTimeMs ascending before progress fallback. (2026-12-22 17:00:00 +0530)

## 2026-12-23
- Verified z-index 40/50 backdrop-to-dialog layering above sticky z-20 navigation chrome. (2026-12-23 09:15:00 +0530)
- Ensured -webkit-backdrop-filter precedes backdrop-filter in compiled CSS output. (2026-12-23 11:00:00 +0530)
- Isolated .typero-modal dimensions from [data-glass-ready] visual overrides. (2026-12-23 12:45:00 +0530)
- Checked WebGL canvas teardown on route changes between Learn and Type. (2026-12-23 14:20:00 +0530)
- Audited zero-latency click/error sound scheduling when sound packs are toggled. (2026-12-23 15:50:00 +0530)
- Confirmed non-blocking large English 25k/450k dictionary tokenization off main thread. (2026-12-23 17:00:00 +0530)

## 2026-12-24
- Verified QA synthetic human typing delays stay safely above bot dwell thresholds. (2026-12-24 09:15:00 +0530)
- Confirmed dual-tab private room codes sync passage length, Lethal flag, and rankings. (2026-12-24 11:00:00 +0530)
- Checked dark ink and non-glow error styling against warm stone surfaces in Aveno. (2026-12-24 12:45:00 +0530)
- Verified 375x812 welcome and mobile workspace scrollWidth parity. (2026-12-24 14:20:00 +0530)
- Audited ignore rules for .tmp/, dist/, node_modules/, and secret .env* files. (2026-12-24 15:50:00 +0530)
- Confirmed zero unintended edits inside src/components/liquid-glass/ components. (2026-12-24 17:00:00 +0530)

## 2026-12-25
- Verified X-Content-Type-Options, X-Frame-Options, and Referrer-Policy response headers. (2026-12-25 09:15:00 +0530)
- Ensured files/*.html shares identical SVG/PNG/ICO assets with public/t-logo/. (2026-12-25 11:00:00 +0530)
- Checked 401/403/422 JSON contracts for unauthenticated, banned, and bot-flagged runs. (2026-12-25 12:45:00 +0530)
- Checked bottom-end toast placement for save confirmation and anti-cheat alerts. (2026-12-25 14:20:00 +0530)
- Verified default supercar color fallback (#facc15) when localStorage Garage is empty. (2026-12-25 15:50:00 +0530)
- Audited Enter restart, Escape lobby return, and dialog close focus return. (2026-12-25 17:00:00 +0530)

## 2026-12-26
- Organized mid-to-late December milestones for Learn, Profile, Anti-Cheat, and Race VS. (2026-12-26 09:15:00 +0530)
- Recorded final {T} keycap icon deployment across web views and PNG result cards. (2026-12-26 11:00:00 +0530)
- Confirmed smooth 60fps 5-car track rendering and zone promotion on typerox.vercel.app. (2026-12-26 12:45:00 +0530)
- Logged 12 passing unit assertions covering anti-cheat bans and Nitro Type pacing. (2026-12-26 14:20:00 +0530)
- Summarized 16 passing full-stack Chromium scenarios across Obsidian and Aveno themes. (2026-12-26 15:50:00 +0530)
- Completed December changelog audit with clean working tree and verified builds. (2026-12-26 17:00:00 +0530)
