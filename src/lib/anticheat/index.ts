/**
 * Monkeytype-style two-stage Anti-Cheat Engine, strike escalation, voluntary leaderboard opt-out,
 * ban state enforcement, SHA-256 blocklist, and client storage integrity verification.
 */

export const BOT_SAVE_FAILED_MESSAGE = 'Failed to save result: possible bot detected'
export const INVALIDATED_MESSAGE = BOT_SAVE_FAILED_MESSAGE
export const BANNED_RESET_MESSAGE = 'Banned users cannot reset their account'
export const BANNED_NOTICE_MESSAGE = 'Account banned — excluded from leaderboards, competitive Race VS rankings, PBs, XP, and account resets.'
export const BLOCKLIST_USERNAME_MESSAGE = 'This username or identifier is blocked due to an anti-cheat ban.'

export const SHORT_MAX_NET_WPM = 450
export const SHORT_MAX_RAW_WPM = 520
export const LONG_MAX_NET_WPM = 380
export const LONG_MAX_RAW_WPM = 450
/** Storage plausibility cap aligned with short-test ceiling so genuine 300-450 WPM runs persist. */
export const MAX_NET_WPM = SHORT_MAX_NET_WPM
export const MAX_RAW_WPM = SHORT_MAX_RAW_WPM

export const INTEGRITY_SIG_KEY = 'typero.sig.v1'
export const MODERATION_KEY = 'typero.moderation.v1'
export const BLOCKLIST_KEY = 'typero.blocklist.v1'
export const STRIKE_WINDOW_MS = 24 * 60 * 60 * 1000
export const STRIKE_DECAY_MS = 7 * 24 * 60 * 60 * 1000
export const AUTO_BAN_STRIKES = 3

const STORAGE_SALT = 'typero-integrity-s4.4.1.2-v2'
const USERNAME_RE = /^[A-Za-z0-9._-]{2,24}$/

const BASELINE_DATE_NOW = Date.now
const BASELINE_PERF_NOW = typeof performance !== 'undefined' ? performance.now : undefined
const BASELINE_PERF_BOUND = typeof performance !== 'undefined' ? performance.now.bind(performance) : undefined

export type AnticheatSeverity = 'none' | 'soft' | 'hard'

export interface AnticheatCheckResult {
  pass: boolean
  reason?: string
  severity: AnticheatSeverity
  logs: string[]
}

export interface TelemetrySnapshot {
  keyDuration: number[]
  keySpacing: number[]
  keyOverlapRate: number
  missingKeyupRatio: number
  trustedKeydowns: number
  untrustedEvents: number
  bulkInjected: boolean
  perfElapsedMs: number
  dateElapsedMs: number
  rafFrames: number
  wasHidden: boolean
  nativeClockOk?: boolean
  automationEnv?: boolean
  lbOptOut?: boolean
}

export interface RunMetricsInput {
  mode?: string
  netWpm: number
  rawWpm?: number
  accuracy?: number
  elapsedMs: number
  charCount: number
  wordCount?: number
  correctChars?: number
  incorrectChars?: number
  extraChars?: number
  expectedKeystrokes?: number
  storageTampered?: boolean
  payloadTampered?: boolean
}

export interface AnticheatLogEntry {
  timestamp: number
  mode: string
  wpm: number
  medianDwellMs: number
  spacingStdDev: number
  reason: string
  severity: 'soft' | 'hard'
}

export interface AnticheatStrikes {
  count: number
  lastStrikeAt: number
  logs: AnticheatLogEntry[]
}

export interface ModerationState {
  banned: boolean
  banReason?: string
  bannedAt?: number
  lbOptOut: boolean
  anticheatStrikes: AnticheatStrikes
}

export interface BlocklistEntry {
  hash: string
  kind: 'username' | 'email' | 'oauth'
  bannedAt: number
  reason?: string
}

export interface LegacyVerdict {
  valid: boolean
  pass: boolean
  reason?: string
  message: string
  severity: AnticheatSeverity
  bannedNow: boolean
  strikeCount: number
  logs: string[]
  telemetry: TelemetrySnapshot
}

const DEFAULT_MODERATION: ModerationState = {
  banned: false,
  lbOptOut: false,
  anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] },
}

export function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function stdDev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length
  return Math.sqrt(variance)
}

/** Verify Date.now and performance.now have not been monkey-patched across Browser and Node 24 WebIDL runtimes. */
export function checkNativeClocks(): boolean {
  try {
    if (Date.now !== BASELINE_DATE_NOW) return false
    const dateSrc = Function.prototype.toString.call(Date.now)
    if (!dateSrc.includes('[native code]')) return false

    if (typeof performance !== 'undefined' && BASELINE_PERF_NOW) {
      if (performance.now !== BASELINE_PERF_NOW && performance.now !== BASELINE_PERF_BOUND) return false
      const perfSrc = Function.prototype.toString.call(performance.now)
      const looksNative = perfSrc.includes('[native code]') || perfSrc.includes('validateThisInternalField')
      if (!looksNative) return false
    }
    return true
  } catch {
    return false
  }
}

export function detectAutomationEnv(): boolean {
  try {
    if (typeof navigator !== 'undefined') {
      if (navigator.webdriver === true) return true
      if (/HeadlessChrome/i.test(navigator.userAgent || '')) return true
    }
    const g = globalThis as Record<string, unknown>
    if ('__playwright__binding__' in g || '__pwInitScripts' in g) return true
    if (typeof document !== 'undefined') {
      if (Object.keys(document).some(k => k.startsWith('$cdc_'))) return true
    }
  } catch {
    // Ignore restricted global access
  }
  return false
}

/** Filter pauses (>1500ms) and isolated single main-thread freeze hiccups from inter-key timings. */
export function filterMainThreadHiccups(spacings: number[]): {
  cleaned: number[]
  burstRunMax: number
} {
  let longestBurst = 0
  let currentBurst = 0
  for (const gap of spacings) {
    if (gap < 12) {
      currentBurst += 1
      if (currentBurst > longestBurst) longestBurst = currentBurst
    } else {
      currentBurst = 0
    }
  }

  const active = spacings.filter(g => g >= 0 && g <= 1500)
  // Drop isolated 1-3 key burst clusters preceded by a frame stall (>90ms) when most of the run is natural human pacing.
  const normalCount = active.filter(g => g >= 18).length
  if (longestBurst <= 3 && active.length >= 10 && normalCount / active.length >= 0.7) {
    const denoised: number[] = []
    for (let i = 0; i < active.length; i++) {
      const prevStalled = i > 0 && active[i - 1] >= 90
      if (active[i] < 12 && (prevStalled || (i > 1 && active[i - 2] >= 90))) continue
      denoised.push(active[i])
    }
    return {
      cleaned: denoised.length >= 6 ? denoised : active,
      burstRunMax: 0,
    }
  }

  return { cleaned: active.length ? active : spacings, burstRunMax: longestBurst }
}

/** Stage 1: Integrity & Sanity validation (clock authenticity, isTrusted, paste/ratio, scaled WPM ceilings). */
export function validateResult(run: RunMetricsInput, telemetry: TelemetrySnapshot): AnticheatCheckResult {
  const logs: string[] = []

  if (run.storageTampered || run.payloadTampered) {
    logs.push('tampered storage or API payload detected')
    return { pass: false, reason: 'tampered_payload', severity: 'hard', logs }
  }

  const nativeClockOk = telemetry.nativeClockOk ?? checkNativeClocks()
  if (!nativeClockOk) {
    logs.push('non-native Date.now or performance.now detected')
    return { pass: false, reason: 'clock_override_detected', severity: 'hard', logs }
  }

  const clockDiff = Math.abs(telemetry.dateElapsedMs - telemetry.perfElapsedMs)
  const clockBase = Math.max(telemetry.perfElapsedMs, 1)
  if (clockDiff > 250 && clockDiff / clockBase > 0.15) {
    logs.push(`dual-clock drift ${Math.round(clockDiff)}ms (${Math.round((clockDiff / clockBase) * 100)}%)`)
    return { pass: false, reason: 'clock_drift_detected', severity: 'hard', logs }
  }

  const perfMs = Math.max(telemetry.perfElapsedMs || run.elapsedMs || 1, 1)
  const hasRafRuntime = typeof window !== 'undefined' && typeof requestAnimationFrame === 'function'
  if (
    (run.charCount >= 12 && perfMs < run.charCount * 4) ||
    (hasRafRuntime && telemetry.perfElapsedMs >= 2000 && telemetry.rafFrames === 0 && !telemetry.wasHidden)
  ) {
    logs.push(`clock tamper: perfMs=${Math.round(perfMs)}, raf=${telemetry.rafFrames}, chars=${run.charCount}`)
    return { pass: false, reason: 'clock_tamper_detected', severity: 'hard', logs }
  }

  if (telemetry.untrustedEvents > 0) {
    const severity: AnticheatSeverity = run.netWpm > 150 ? 'hard' : 'soft'
    logs.push(`untrusted events=${telemetry.untrustedEvents} at ${Math.round(run.netWpm)} WPM`)
    return {
      pass: false,
      reason: run.netWpm > 150 ? 'untrusted_high_speed_injection' : 'untrusted_event_detected',
      severity,
      logs,
    }
  }

  if (telemetry.bulkInjected) {
    const severity: AnticheatSeverity = run.netWpm > 150 ? 'hard' : 'soft'
    logs.push('paste, drop, or bulk text injection blocked')
    return { pass: false, reason: 'bulk_input_detected', severity, logs }
  }

  const requiredKeys = Math.max(0, run.expectedKeystrokes ?? run.charCount)
  if (requiredKeys >= 5 && telemetry.trustedKeydowns < requiredKeys * 0.85) {
    const ratioPct = Math.round((telemetry.trustedKeydowns / requiredKeys) * 100)
    const severity: AnticheatSeverity = run.netWpm > 150 ? 'hard' : 'soft'
    logs.push(`trusted keydown ratio ${ratioPct}% (< 85%)`)
    return { pass: false, reason: 'insufficient_trusted_keystrokes', severity, logs }
  }

  const net = Number.isFinite(run.netWpm) ? run.netWpm : 0
  const raw = Number.isFinite(run.rawWpm) ? Number(run.rawWpm) : net
  const words = run.wordCount ?? run.charCount / 5
  const elapsedMs = Math.max(perfMs, run.elapsedMs || 0)
  const isLongRun = elapsedMs >= 30_000 || words >= 25

  if (net > SHORT_MAX_NET_WPM || raw > SHORT_MAX_RAW_WPM) {
    logs.push(`impossible run speed: net=${Math.round(net)} raw=${Math.round(raw)}`)
    return { pass: false, reason: 'impossible_wpm_exceeded', severity: 'hard', logs }
  }
  if (isLongRun && (net > LONG_MAX_NET_WPM || raw > LONG_MAX_RAW_WPM)) {
    logs.push(`sustained ceiling exceeded: net=${Math.round(net)} raw=${Math.round(raw)} words=${words.toFixed(1)}`)
    return { pass: false, reason: 'sustained_wpm_ceiling_exceeded', severity: 'hard', logs }
  }

  logs.push('validateResult passed')
  return { pass: true, severity: 'none', logs }
}

/** Stage 2: Biometric keystroke timing & automation environment detection. */
export function detectBot(run: RunMetricsInput, telemetry: TelemetrySnapshot): AnticheatCheckResult {
  const logs: string[] = []
  if (telemetry.lbOptOut) {
    logs.push('lbOptOut active: relaxed biometric checks for local assistive/QMK practice')
    return { pass: true, severity: 'none', logs }
  }

  const { cleaned, burstRunMax } = filterMainThreadHiccups(telemetry.keySpacing)
  const spacingStd = stdDev(cleaned)
  const dwellMed = median(telemetry.keyDuration)
  const dwellStd = stdDev(telemetry.keyDuration)
  const net = Number.isFinite(run.netWpm) ? run.netWpm : 0
  const envAuto = telemetry.automationEnv ?? detectAutomationEnv()

  if (envAuto && (net > 110 || (cleaned.length >= 15 && spacingStd < 6))) {
    logs.push(`automation environment at net=${Math.round(net)} spacingStd=${spacingStd.toFixed(2)}`)
    return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
  }

  if (run.charCount >= 15 && net > 125) {
    if (telemetry.keyDuration.length >= 15 && dwellMed < 10) {
      logs.push(`sub-human dwell median=${dwellMed.toFixed(2)}ms at ${Math.round(net)} WPM`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
    if (telemetry.missingKeyupRatio > 0.4) {
      logs.push(`missing keyup ratio=${(telemetry.missingKeyupRatio * 100).toFixed(1)}%`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
    if (cleaned.length >= 25 && spacingStd < 6) {
      logs.push(`robotic key spacing stdDev=${spacingStd.toFixed(2)}ms over ${cleaned.length} keys`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
    if (telemetry.keyDuration.length >= 25 && dwellStd < 3.5) {
      logs.push(`robotic key dwell stdDev=${dwellStd.toFixed(2)}ms over ${telemetry.keyDuration.length} keys`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
    if (net > 150 && telemetry.keyOverlapRate === 0 && dwellMed < 18) {
      logs.push(`sequential auto-typer pattern: 0% overlap, dwell=${dwellMed.toFixed(2)}ms`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
    if (burstRunMax > 5) {
      logs.push(`sustained zero-delay burst=${burstRunMax} consecutive <12ms gaps`)
      return { pass: false, reason: 'possible_bot_detected', severity: 'soft', logs }
    }
  }

  logs.push('detectBot passed')
  return { pass: true, severity: 'none', logs }
}

/** Combined two-stage check helper for both client sessions and backend endpoints. */
export function evaluateTwoStageAnticheat(run: RunMetricsInput, telemetry: TelemetrySnapshot): AnticheatCheckResult {
  const stage1 = validateResult(run, telemetry)
  if (!stage1.pass) return stage1
  const stage2 = detectBot(run, telemetry)
  if (!stage2.pass) return { ...stage2, logs: [...stage1.logs, ...stage2.logs] }
  return { pass: true, severity: 'none', logs: [...stage1.logs, ...stage2.logs] }
}

/** Recompute authoritative WPM and accuracy on server or audit boundaries from character counts + duration. */
export function recomputeRunMetrics(params: {
  correctChars: number
  incorrectChars?: number
  extraChars?: number
  typedChars?: number
  durationMs: number
}): { netWpm: number; rawWpm: number; accuracy: number; elapsedMs: number } {
  const elapsedMs = Math.max(100, Number(params.durationMs) || 100)
  const correct = Math.max(0, Number(params.correctChars) || 0)
  const incorrect = Math.max(0, Number(params.incorrectChars) || 0)
  const extra = Math.max(0, Number(params.extraChars) || 0)
  const typed = Math.max(correct + incorrect + extra, Number(params.typedChars) || 0)
  const mins = elapsedMs / 60_000
  const rawWpm = Math.round((typed / 5) / mins)
  const netWpm = Math.max(0, Math.round((correct / 5) / mins))
  const totalAttempts = Math.max(1, correct + incorrect + extra)
  const accuracy = Math.min(100, Math.max(0, Math.round((correct / totalAttempts) * 100)))
  return { netWpm, rawWpm, accuracy, elapsedMs }
}

/** Pure RFC 6234 SHA-256 hex digest (matches Node crypto / WebCrypto / pgcrypto bit-for-bit synchronously). */
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])
const rotr = (n: number, bits: number) => (n >>> bits) | (n << (32 - bits))

export function sha256Hex(raw: string): string {
  const bytes = new TextEncoder().encode(raw.trim().toLowerCase())
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(bytes)
  buf[bytes.length] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(paddedLen - 4, bitLen >>> 0, false)

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const w = new Uint32Array(64)

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      hh = g; g = f; f = e; e = (d + temp1) >>> 0
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0
  }
  return Array.from(h, v => v.toString(16).padStart(8, '0')).join('')
}

/** Deterministic keyed FNV-1a signature for client storage integrity checks. */
export function computeIntegritySignature(key: string, payloadJson: string): string {
  const input = `${STORAGE_SALT}|${key}|${payloadJson}`
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b1
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i)
    h1 ^= c
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= c + (i & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(36)}.${(h2 >>> 0).toString(36)}`
}

export function signStorageKey(key: string, payload: unknown): void {
  if (typeof localStorage === 'undefined') return
  try {
    const raw = JSON.stringify(payload)
    const sigs = JSON.parse(localStorage.getItem(INTEGRITY_SIG_KEY) ?? '{}') as Record<string, string>
    sigs[key] = computeIntegritySignature(key, raw)
    localStorage.setItem(INTEGRITY_SIG_KEY, JSON.stringify(sigs))
  } catch {
    // Ignore storage quota errors
  }
}

export function verifyStorageRaw(key: string, rawJson: string | null): boolean {
  if (!rawJson || typeof localStorage === 'undefined') return true
  try {
    const sigs = JSON.parse(localStorage.getItem(INTEGRITY_SIG_KEY) ?? 'null') as Record<string, string> | null
    const expected = sigs?.[key]
    if (!expected) return true
    return expected === computeIntegritySignature(key, rawJson)
  } catch {
    return false
  }
}

function safeNotifySave(key: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('typero:save', { detail: key }))
  }
}

export function readModerationState(): ModerationState {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_MODERATION, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } }
  try {
    const raw = localStorage.getItem(MODERATION_KEY)
    if (!raw) return { ...DEFAULT_MODERATION, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } }
    if (!verifyStorageRaw(MODERATION_KEY, raw)) {
      return {
        banned: true,
        banReason: 'Tampered moderation storage detected',
        bannedAt: Date.now(),
        lbOptOut: true,
        anticheatStrikes: { count: AUTO_BAN_STRIKES, lastStrikeAt: Date.now(), logs: [] },
      }
    }
    const parsed = JSON.parse(raw) as Partial<ModerationState>
    const strikes = parsed.anticheatStrikes
    return {
      banned: Boolean(parsed.banned),
      banReason: typeof parsed.banReason === 'string' ? parsed.banReason : undefined,
      bannedAt: typeof parsed.bannedAt === 'number' ? parsed.bannedAt : undefined,
      lbOptOut: Boolean(parsed.lbOptOut),
      anticheatStrikes: {
        count: Number.isFinite(strikes?.count) ? Math.max(0, Number(strikes?.count)) : 0,
        lastStrikeAt: Number.isFinite(strikes?.lastStrikeAt) ? Math.max(0, Number(strikes?.lastStrikeAt)) : 0,
        logs: Array.isArray(strikes?.logs) ? strikes.logs.slice(-50) : [],
      },
    }
  } catch {
    return { ...DEFAULT_MODERATION, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } }
  }
}

export function writeModerationState(next: ModerationState): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(MODERATION_KEY, JSON.stringify(next))
    signStorageKey(MODERATION_KEY, next)
    safeNotifySave(MODERATION_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function readBlocklist(): BlocklistEntry[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(BLOCKLIST_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function addToBlocklist(
  identifiers: { username?: string | null; email?: string | null; oauthId?: string | null },
  reason?: string,
  now = Date.now(),
): BlocklistEntry[] {
  const existing = readBlocklist()
  const map = new Map(existing.map(entry => [entry.hash, entry]))
  const pairs: Array<['username' | 'email' | 'oauth', string | null | undefined]> = [
    ['username', identifiers.username],
    ['email', identifiers.email],
    ['oauth', identifiers.oauthId],
  ]
  for (const [kind, value] of pairs) {
    if (!value || !value.trim()) continue
    const hash = sha256Hex(value)
    if (!map.has(hash)) map.set(hash, { hash, kind, bannedAt: now, reason })
  }
  const updated = Array.from(map.values())
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(BLOCKLIST_KEY, JSON.stringify(updated))
      signStorageKey(BLOCKLIST_KEY, updated)
      safeNotifySave(BLOCKLIST_KEY)
    } catch {
      // Ignore storage errors
    }
  }
  return updated
}

export function isIdentifierBlocklisted(identifier: string | null | undefined): boolean {
  if (!identifier || !identifier.trim()) return false
  const target = sha256Hex(identifier)
  return readBlocklist().some(entry => entry.hash === target)
}

/** Pure escalation reducer usable by both local engine and server API endpoints. */
export function applyModerationDecision(
  state: ModerationState,
  verdict: AnticheatCheckResult,
  meta: {
    mode: string
    wpm: number
    medianDwellMs?: number
    spacingStdDev?: number
    now?: number
  },
): { nextState: ModerationState; bannedNow: boolean; strikeAdded: boolean } {
  const now = meta.now ?? Date.now()

  if (state.banned) {
    return { nextState: state, bannedNow: false, strikeAdded: false }
  }

  // Clean run: decay accumulated soft strikes after 7 days without violations.
  if (verdict.pass) {
    if (state.anticheatStrikes.count > 0 && state.anticheatStrikes.lastStrikeAt > 0 && now - state.anticheatStrikes.lastStrikeAt >= STRIKE_DECAY_MS) {
      return {
        nextState: {
          ...state,
          anticheatStrikes: {
            ...state.anticheatStrikes,
            count: 0,
            lastStrikeAt: 0,
          },
        },
        bannedNow: false,
        strikeAdded: false,
      }
    }
    return { nextState: state, bannedNow: false, strikeAdded: false }
  }

  const severity: 'soft' | 'hard' = verdict.severity === 'hard' ? 'hard' : 'soft'
  const entry: AnticheatLogEntry = {
    timestamp: now,
    mode: meta.mode,
    wpm: Math.round(meta.wpm),
    medianDwellMs: Math.round((meta.medianDwellMs ?? 0) * 10) / 10,
    spacingStdDev: Math.round((meta.spacingStdDev ?? 0) * 10) / 10,
    reason: verdict.reason ?? 'possible_bot_detected',
    severity,
  }

  const decayedCount =
    state.anticheatStrikes.lastStrikeAt > 0 && now - state.anticheatStrikes.lastStrikeAt >= STRIKE_DECAY_MS
      ? 0
      : state.anticheatStrikes.count

  const nextLogs = [...state.anticheatStrikes.logs, entry].slice(-50)
  const recent24hSoftCount = nextLogs.filter(log => log.severity === 'soft' && now - log.timestamp <= STRIKE_WINDOW_MS).length
  const nextCount = severity === 'hard' ? Math.max(decayedCount + 1, AUTO_BAN_STRIKES) : decayedCount + 1

  const shouldBan = severity === 'hard' || recent24hSoftCount >= AUTO_BAN_STRIKES
  const banReason = severity === 'hard'
    ? `Hard anti-cheat violation (${entry.reason})`
    : `${AUTO_BAN_STRIKES} bot-detection strikes within 24 hours`

  const nextState: ModerationState = {
    ...state,
    banned: shouldBan,
    banReason: shouldBan ? banReason : state.banReason,
    bannedAt: shouldBan ? now : state.bannedAt,
    anticheatStrikes: {
      count: nextCount,
      lastStrikeAt: now,
      logs: nextLogs,
    },
  }

  return { nextState, bannedNow: shouldBan, strikeAdded: true }
}

export function setLbOptOut(enabled: boolean): ModerationState {
  const cur = readModerationState()
  const next: ModerationState = { ...cur, lbOptOut: Boolean(enabled) }
  writeModerationState(next)
  return next
}

export function canResetAccount(state = readModerationState()): { ok: boolean; error?: string } {
  if (state.banned) return { ok: false, error: BANNED_RESET_MESSAGE }
  return { ok: true }
}

export function canUseUsername(
  nextUsername: string,
  state = readModerationState(),
): { ok: boolean; error?: string } {
  if (state.banned) return { ok: false, error: BANNED_RESET_MESSAGE }
  const clean = sanitizeUsername(nextUsername)
  if (!clean) return { ok: false, error: 'Enter 2–24 letters, numbers, dots, underscores or hyphens.' }
  if (isIdentifierBlocklisted(clean)) return { ok: false, error: BLOCKLIST_USERNAME_MESSAGE }
  return { ok: true }
}

/** Reset local progress while strictly blocking banned accounts and always preserving hashed blocklist entries. */
export function resetAccountData(): { ok: boolean; error?: string } {
  const guard = canResetAccount()
  if (!guard.ok) return guard
  if (typeof localStorage !== 'undefined') {
    const keysToClear = [
      'typero.progress.v1',
      'typero.telemetry.v1',
      'typero.course.v1',
      'typero.race.history',
      'typero.garage.v1',
      'typero.profile.v1',
      'typero.stats.v1',
      'typero.username',
      'typero.cloud.outbox',
    ]
    for (const k of keysToClear) {
      try { localStorage.removeItem(k) } catch {}
    }
    writeModerationState({ ...DEFAULT_MODERATION, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } })
  }
  return { ok: true }
}

export function isLeaderboardEligible(state = readModerationState()): boolean {
  return !state.banned && !state.lbOptOut
}

export class AntiCheatSession {
  private started = false
  private perfStart = 0
  private dateStart = 0
  private rafFrames = 0
  private rafId: number | null = null
  private wasHidden = false
  private lastKeyDownAt: number | null = null
  private keySpacings: number[] = []
  private keyDurations: number[] = []
  private pendingDowns = new Map<string, number>()
  private trustedKeyDowns = 0
  private untrustedEvents = 0
  private matchedKeyUps = 0
  private overlapKeyDowns = 0
  private bulkInjected = false
  private onVisibility = () => {
    if (typeof document !== 'undefined' && document.hidden) this.wasHidden = true
  }

  start(): void {
    this.dispose()
    this.started = true
    this.perfStart = performance.now()
    this.dateStart = Date.now()
    this.rafFrames = 0
    this.wasHidden = typeof document !== 'undefined' ? document.hidden : false
    this.lastKeyDownAt = null
    this.keySpacings = []
    this.keyDurations = []
    this.pendingDowns.clear()
    this.trustedKeyDowns = 0
    this.untrustedEvents = 0
    this.matchedKeyUps = 0
    this.overlapKeyDowns = 0
    this.bulkInjected = false

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility)
    }
    if (typeof requestAnimationFrame === 'function') {
      const tick = () => {
        if (!this.started) return
        this.rafFrames += 1
        this.rafId = requestAnimationFrame(tick)
      }
      this.rafId = requestAnimationFrame(tick)
    }
  }

  dispose(): void {
    this.started = false
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility)
    }
  }

  markUntrusted(): void {
    this.untrustedEvents += 1
  }

  markBulkInjection(): void {
    this.bulkInjected = true
  }

  recordKeyDown(event: KeyboardEvent | { isTrusted?: boolean; repeat?: boolean; key?: string; code?: string }): boolean {
    if (!isTrustedInputEvent(event)) {
      this.untrustedEvents += 1
      return false
    }
    if (!this.started) this.start()
    if (event.repeat) return true

    const now = performance.now()
    const keyToken = String(event.code || event.key || this.trustedKeyDowns)
    if (this.pendingDowns.size > 0 && !this.pendingDowns.has(keyToken)) {
      this.overlapKeyDowns += 1
    }
    this.trustedKeyDowns += 1
    if (!this.pendingDowns.has(keyToken)) this.pendingDowns.set(keyToken, now)

    if (this.lastKeyDownAt !== null) {
      this.keySpacings.push(now - this.lastKeyDownAt)
    }
    this.lastKeyDownAt = now
    return true
  }

  recordKeyUp(event: KeyboardEvent | { isTrusted?: boolean; key?: string; code?: string }): void {
    if (!isTrustedInputEvent(event)) {
      this.untrustedEvents += 1
      return
    }
    if (!this.started) return
    const keyToken = String(event.code || event.key || '')
    const downAt = this.pendingDowns.get(keyToken)
    if (downAt === undefined) return
    this.pendingDowns.delete(keyToken)
    this.matchedKeyUps += 1
    this.keyDurations.push(Math.max(0, performance.now() - downAt))
  }

  snapshotTelemetry(lbOptOut = readModerationState().lbOptOut): TelemetrySnapshot {
    const perfElapsedMs = this.started ? Math.max(1, performance.now() - this.perfStart) : 0
    const dateElapsedMs = this.started ? Math.max(0, Date.now() - this.dateStart) : 0
    const overlapRate = this.trustedKeyDowns > 1 ? this.overlapKeyDowns / this.trustedKeyDowns : 0
    const missingRatio = this.trustedKeyDowns > 0
      ? Math.max(0, this.trustedKeyDowns - this.matchedKeyUps) / this.trustedKeyDowns
      : 0

    return {
      keyDuration: [...this.keyDurations],
      keySpacing: [...this.keySpacings],
      keyOverlapRate: overlapRate,
      missingKeyupRatio: missingRatio,
      trustedKeydowns: this.trustedKeyDowns,
      untrustedEvents: this.untrustedEvents,
      bulkInjected: this.bulkInjected,
      perfElapsedMs,
      dateElapsedMs,
      rafFrames: this.rafFrames,
      wasHidden: this.wasHidden,
      nativeClockOk: checkNativeClocks(),
      automationEnv: detectAutomationEnv(),
      lbOptOut,
    }
  }

  /** Run two-stage check + strike escalation / ban + blocklist update + return verdict for callers. */
  evaluate(stats: RunMetricsInput, now = Date.now()): LegacyVerdict {
    const moderation = readModerationState()
    const telemetry = this.snapshotTelemetry(moderation.lbOptOut)
    if (!this.started) {
      telemetry.perfElapsedMs = Math.max(1, stats.elapsedMs || 1)
      telemetry.dateElapsedMs = Math.max(0, stats.elapsedMs || 0)
    }

    this.dispose()

    if (moderation.banned) {
      return {
        valid: false,
        pass: false,
        reason: 'account_banned',
        message: BANNED_NOTICE_MESSAGE,
        severity: 'hard',
        bannedNow: false,
        strikeCount: moderation.anticheatStrikes.count,
        logs: ['account is already banned'],
        telemetry,
      }
    }

    const result = evaluateTwoStageAnticheat(stats, telemetry)
    const { cleaned } = filterMainThreadHiccups(telemetry.keySpacing)
    const { nextState, bannedNow } = applyModerationDecision(moderation, result, {
      mode: stats.mode || 'type',
      wpm: stats.netWpm,
      medianDwellMs: median(telemetry.keyDuration),
      spacingStdDev: stdDev(cleaned),
      now,
    })

    if (nextState !== moderation) {
      writeModerationState(nextState)
    }
    if (bannedNow && typeof localStorage !== 'undefined') {
      const handle = sanitizeUsername(localStorage.getItem('typero.username'))
      addToBlocklist({ username: handle }, nextState.banReason, now)
    }

    const message = !result.pass
      ? bannedNow
        ? `${BOT_SAVE_FAILED_MESSAGE} (account banned)`
        : BOT_SAVE_FAILED_MESSAGE
      : ''

    return {
      valid: result.pass,
      pass: result.pass,
      reason: result.reason,
      message,
      severity: result.severity,
      bannedNow,
      strikeCount: nextState.anticheatStrikes.count,
      logs: result.logs,
      telemetry,
    }
  }
}

export function isTrustedInputEvent(event: { isTrusted?: boolean } | null | undefined): boolean {
  return Boolean(event && event.isTrusted === true)
}

export function isBulkInputInjection(event: Pick<InputEvent, 'inputType' | 'data' | 'isComposing' | 'isTrusted'>): boolean {
  if (!event || event.isTrusted !== true) return true
  const kind = event.inputType || ''
  if (kind === 'insertFromPaste' || kind === 'insertFromDrop' || kind === 'insertReplacementText') return true
  if (kind === 'insertText' && !event.isComposing && typeof event.data === 'string' && event.data.length > 1) return true
  return false
}

export function isPlausibleScore(wpm: unknown, rawWpm?: unknown, accuracy?: unknown): boolean {
  const w = Number(wpm)
  if (!Number.isFinite(w) || w < 0 || w > MAX_NET_WPM) return false
  if (rawWpm !== undefined) {
    const r = Number(rawWpm)
    if (!Number.isFinite(r) || r < 0 || r > MAX_RAW_WPM) return false
  }
  if (accuracy !== undefined) {
    const a = Number(accuracy)
    if (!Number.isFinite(a) || a < 0 || a > 100) return false
  }
  return true
}

export function sanitizeUsername(raw: string | null | undefined, fallback = ''): string {
  const clean = String(raw ?? '').trim().replace(/^@+/, '')
  return USERNAME_RE.test(clean) ? clean : fallback
}

export function escapeCsvFormula(value: string | number): string {
  const str = String(value)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return /[",\n\r]/.test(neutralized) ? `"${neutralized.replace(/"/g, '""')}"` : neutralized
}

export function clampCustomInputText(raw: string, maxChars = 25_000): string {
  return String(raw ?? '').slice(0, maxChars)
}

export function installAntiCheatBridge(): void {
  const bridge = Object.freeze({
    INVALIDATED_MESSAGE: BOT_SAVE_FAILED_MESSAGE,
    BOT_SAVE_FAILED_MESSAGE,
    BANNED_RESET_MESSAGE,
    BANNED_NOTICE_MESSAGE,
    MAX_NET_WPM,
    MAX_RAW_WPM,
    isTrusted: isTrustedInputEvent,
    isBulkInjection: isBulkInputInjection,
    createSession: () => new AntiCheatSession(),
    validateResult,
    detectBot,
    readModeration: readModerationState,
    setLbOptOut,
    isLeaderboardEligible,
    canResetAccount,
    resetAccountData,
    canUseUsername,
    isIdentifierBlocklisted,
    signStorage: signStorageKey,
    verifyStorageRaw,
    isPlausibleScore,
    sanitizeUsername,
  })
  try {
    Object.defineProperty(window, 'TyperoAntiCheat', {
      value: bridge,
      configurable: false,
      writable: false,
      enumerable: false,
    })
  } catch {
    // Bridge already defined on hot reload
  }
}
