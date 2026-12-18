import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { processAccountAction, type AccountStoreAdapter } from '../../api/account'
import {
  BANNED_SCORE_ERROR,
  processSubmitResult,
  type BlocklistRecord,
  type ServerAccountRecord,
  type ServerStoreAdapter,
} from '../../api/submit-result'
import {
  addToBlocklist,
  applyModerationDecision,
  BANNED_RESET_MESSAGE,
  BLOCKLIST_KEY,
  BLOCKLIST_USERNAME_MESSAGE,
  BOT_SAVE_FAILED_MESSAGE,
  canResetAccount,
  canUseUsername,
  detectBot,
  evaluateTwoStageAnticheat,
  isIdentifierBlocklisted,
  isLeaderboardEligible,
  MODERATION_KEY,
  readBlocklist,
  readModerationState,
  resetAccountData,
  setLbOptOut,
  sha256Hex,
  STRIKE_DECAY_MS,
  validateResult,
  type ModerationState,
  type RunMetricsInput,
  type TelemetrySnapshot,
} from '../../src/lib/anticheat/index'

function makeMemoryLocalStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => { store.set(key, String(val)) },
    removeItem: (key: string) => { store.delete(key) },
    clear: () => { store.clear() },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size },
  }
}

function makeHuman305Trace(charCount = 70): { run: RunMetricsInput; telemetry: TelemetrySnapshot } {
  const durations = Array.from({ length: charCount }, (_, i) => 28 + ((i * 7) % 19))
  const spacings = Array.from({ length: charCount - 1 }, (_, i) => 26 + ((i * 13) % 24))
  // Elapsed ~2.75s across 70 chars -> ~305 WPM
  const elapsedMs = Math.round((charCount / 5 / 305) * 60_000)
  return {
    run: {
      mode: 'words 15 · English',
      netWpm: 305,
      rawWpm: 312,
      accuracy: 99,
      elapsedMs,
      charCount,
      wordCount: charCount / 5,
      expectedKeystrokes: charCount,
    },
    telemetry: {
      keyDuration: durations,
      keySpacing: spacings,
      keyOverlapRate: 0.34,
      missingKeyupRatio: 0.02,
      trustedKeydowns: charCount,
      untrustedEvents: 0,
      bulkInjected: false,
      perfElapsedMs: elapsedMs,
      dateElapsedMs: elapsedMs,
      rafFrames: 165,
      wasHidden: false,
      nativeClockOk: true,
      automationEnv: false,
      lbOptOut: false,
    },
  }
}

function makeBotTrace(wpm = 220, charCount = 50): { run: RunMetricsInput; telemetry: TelemetrySnapshot } {
  const elapsedMs = Math.round((charCount / 5 / wpm) * 60_000)
  return {
    run: {
      mode: 'time 15s · English',
      netWpm: wpm,
      rawWpm: wpm,
      accuracy: 100,
      elapsedMs,
      charCount,
      wordCount: charCount / 5,
      expectedKeystrokes: charCount,
    },
    telemetry: {
      keyDuration: Array.from({ length: charCount }, () => 4),
      keySpacing: Array.from({ length: charCount - 1 }, () => 45),
      keyOverlapRate: 0,
      missingKeyupRatio: 0,
      trustedKeydowns: charCount,
      untrustedEvents: 0,
      bulkInjected: false,
      perfElapsedMs: elapsedMs,
      dateElapsedMs: elapsedMs,
      rafFrames: 120,
      wasHidden: false,
      nativeClockOk: true,
      automationEnv: false,
      lbOptOut: false,
    },
  }
}

function createInMemoryServerStore(initialAccount: ServerAccountRecord) {
  let account: ServerAccountRecord | null = structuredClone(initialAccount)
  const blocklist: BlocklistRecord[] = []
  const savedScores: Array<Record<string, unknown>> = []
  let progressCleared = false

  const serverAdapter: ServerStoreAdapter = {
    async getAccount(userId) {
      return account && account.userId === userId ? structuredClone(account) : null
    },
    async saveAccount(next) {
      account = structuredClone(next)
    },
    async hasBlocklistMatch(hashes) {
      return blocklist.some(
        entry =>
          (entry.email_hash && hashes.includes(entry.email_hash)) ||
          (entry.username_hash && hashes.includes(entry.username_hash)),
      )
    },
    async addBlocklistEntry(entry) {
      blocklist.push(entry)
    },
    async getPreviousBestWpm() {
      return savedScores.reduce((max, row) => Math.max(max, Number(row.wpm) || 0), 0)
    },
    async saveScore(score) {
      savedScores.push(score)
      return {
        id: score.runId,
        user_id: score.userId,
        mode: score.mode,
        submode: score.submode,
        wpm: score.wpm,
        raw_wpm: score.rawWpm,
        accuracy: score.accuracy,
        consistency: score.consistency,
        chars: score.chars,
        duration_ms: score.durationMs,
        is_pb: score.isPb,
        created_at: new Date().toISOString(),
      }
    },
  }

  const accountAdapter: AccountStoreAdapter = {
    async getAccount(userId) {
      return account && account.userId === userId ? structuredClone(account) : null
    },
    hasBlocklistMatch: serverAdapter.hasBlocklistMatch,
    async clearAccountProgress() {
      progressCleared = true
    },
    async updateUsername(_userId, username) {
      if (account) account.username = username
    },
    async deleteAccountKeepBlocklist() {
      account = null
    },
  }

  return {
    serverAdapter,
    accountAdapter,
    getAccount: () => account,
    getBlocklist: () => blocklist,
    getSavedScores: () => savedScores,
    wasProgressCleared: () => progressCleared,
  }
}

describe('Monkeytype-Style Anti-Cheat, Strike Escalation & Account Ban System', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeMemoryLocalStorage())
  })

  it('passes a realistic 305 WPM human trace (with rollover, variance, and brief freeze hiccup) with 0 strikes', async () => {
    const { run, telemetry } = makeHuman305Trace(70)
    // Inject 1 isolated main-thread freeze hiccup (stall + 2 queued keys) into middle of normal spacings
    telemetry.keySpacing.splice(20, 0, 145, 3, 4)

    const s1 = validateResult(run, telemetry)
    const s2 = detectBot(run, telemetry)
    const combined = evaluateTwoStageAnticheat(run, telemetry)
    expect(s1.pass).toBe(true)
    expect(s2.pass).toBe(true)
    expect(combined).toMatchObject({ pass: true, severity: 'none' })

    const backend = createInMemoryServerStore({
      userId: 'user-305',
      username: 'fast_human',
      email: 'human@example.com',
      moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    })

    const res = await processSubmitResult(
      {
        userId: 'user-305',
        runId: 'run-305',
        mode: 'words 15 · English',
        durationMs: run.elapsedMs,
        correctChars: 69,
        incorrectChars: 1,
        extraChars: 0,
        typedChars: 70,
        wordCount: 14,
        expectedKeystrokes: 70,
        telemetry,
      },
      backend.serverAdapter,
    )

    expect(res.status).toBe(200)
    expect(res.saved).toBe(true)
    expect(res.leaderboardSaved).toBe(true)
    expect(res.moderation.banned).toBe(false)
    expect(res.moderation.anticheatStrikes.count).toBe(0)
    expect(backend.getSavedScores()).toHaveLength(1)
  })

  it('rejects a single flagged bot run with exact message and records Strike 1 without instant ban', async () => {
    const bot = makeBotTrace(215, 50)
    const backend = createInMemoryServerStore({
      userId: 'user-bot1',
      username: 'script_tester',
      email: 'tester@example.com',
      moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    })

    const res = await processSubmitResult(
      {
        userId: 'user-bot1',
        runId: 'run-bot-1',
        mode: 'time 15s · English',
        durationMs: bot.run.elapsedMs,
        correctChars: 50,
        incorrectChars: 0,
        extraChars: 0,
        typedChars: 50,
        expectedKeystrokes: 50,
        telemetry: bot.telemetry,
      },
      backend.serverAdapter,
      1_700_000_000_000,
    )

    expect(res.status).toBe(422)
    expect(res.saved).toBe(false)
    expect(res.leaderboardSaved).toBe(false)
    expect(res.error).toBe(BOT_SAVE_FAILED_MESSAGE)
    expect(res.reason).toBe('possible_bot_detected')
    expect(res.severity).toBe('soft')
    expect(res.moderation.banned).toBe(false)
    expect(res.moderation.anticheatStrikes.count).toBe(1)
    expect(res.moderation.anticheatStrikes.logs).toHaveLength(1)
    expect(backend.getSavedScores()).toHaveLength(0)

    // Decays after 7 days of clean human run
    const clean = makeHuman305Trace(70)
    const after7Days = 1_700_000_000_000 + STRIKE_DECAY_MS + 1000
    const decayed = await processSubmitResult(
      {
        userId: 'user-bot1',
        runId: 'run-clean-after-7d',
        mode: 'words 15',
        durationMs: clean.run.elapsedMs,
        correctChars: 70,
        expectedKeystrokes: 70,
        telemetry: clean.telemetry,
      },
      backend.serverAdapter,
      after7Days,
    )
    expect(decayed.status).toBe(200)
    expect(decayed.moderation.anticheatStrikes.count).toBe(0)
  })

  it('escalates 3 bot strikes within 24h to banned=true, populates SHA-256 blocklist, blocks reset, and prevents re-registration after deletion', async () => {
    const bot = makeBotTrace(210, 50)
    const backend = createInMemoryServerStore({
      userId: 'user-3strike',
      username: 'CheaterZero',
      email: 'Cheater@Example.com',
      oauthId: 'github:991122',
      moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    })

    const t0 = 1_700_000_000_000
    for (let i = 1; i <= 3; i++) {
      const res = await processSubmitResult(
        {
          userId: 'user-3strike',
          runId: `strike-${i}`,
          mode: 'type',
          durationMs: bot.run.elapsedMs,
          correctChars: 50,
          expectedKeystrokes: 50,
          telemetry: bot.telemetry,
        },
        backend.serverAdapter,
        t0 + i * 60_000,
      )
      if (i < 3) {
        expect(res.status).toBe(422)
        expect(res.bannedNow).toBe(false)
        expect(res.moderation.banned).toBe(false)
        expect(res.moderation.anticheatStrikes.count).toBe(i)
      } else {
        expect(res.status).toBe(422)
        expect(res.bannedNow).toBe(true)
        expect(res.error).toBe(BOT_SAVE_FAILED_MESSAGE)
        expect(res.moderation.banned).toBe(true)
        expect(res.moderation.anticheatStrikes.count).toBe(3)
      }
    }

    // Verify SHA-256 hashes written to blocklist match node:crypto sha256(lowercase trimmed)
    const expectedUserHash = createHash('sha256').update('cheaterzero').digest('hex')
    const expectedEmailHash = createHash('sha256').update('cheater@example.com').digest('hex')
    expect(sha256Hex('CheaterZero')).toBe(expectedUserHash)
    expect(backend.getBlocklist()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          email_hash: expectedEmailHash,
          username_hash: expectedUserHash,
        }),
      ]),
    )

    // Banned user blocked from resetting account or renaming
    const resetDenied = await processAccountAction({ type: 'reset', userId: 'user-3strike' }, backend.accountAdapter)
    expect(resetDenied.status).toBe(403)
    expect(resetDenied.ok).toBe(false)
    expect(resetDenied.error).toBe(BANNED_RESET_MESSAGE)
    expect(backend.wasProgressCleared()).toBe(false)

    // Subsequent clean or Race VS score submission is blocked
    const clean = makeHuman305Trace(70)
    const blockedScore = await processSubmitResult(
      {
        userId: 'user-3strike',
        runId: 'race-win-attempt',
        mode: 'race · Lethal Race',
        durationMs: clean.run.elapsedMs,
        correctChars: 70,
        expectedKeystrokes: 70,
        telemetry: clean.telemetry,
      },
      backend.serverAdapter,
      t0 + 300_000,
    )
    expect(blockedScore.status).toBe(403)
    expect(blockedScore.error).toBe(BANNED_SCORE_ERROR)
    expect(blockedScore.saved).toBe(false)
    expect(blockedScore.leaderboardSaved).toBe(false)
    expect(backend.getSavedScores()).toHaveLength(0)

    // Account deletion retains hashed blocklist and blocks re-registering same handle/email
    const delRes = await processAccountAction({ type: 'deleteAccount', userId: 'user-3strike' }, backend.accountAdapter)
    expect(delRes.status).toBe(200)
    expect(backend.getAccount()).toBeNull()

    const reregisterHandle = await processAccountAction(
      { type: 'register', username: 'cheaterzero', email: 'fresh@example.com' },
      backend.accountAdapter,
    )
    expect(reregisterHandle.status).toBe(403)
    expect(reregisterHandle.error).toBe(BLOCKLIST_USERNAME_MESSAGE)

    const reregisterEmail = await processAccountAction(
      { type: 'register', username: 'brand_new_handle', email: 'cheater@example.com' },
      backend.accountAdapter,
    )
    expect(reregisterEmail.status).toBe(403)
    expect(reregisterEmail.error).toBe(BLOCKLIST_USERNAME_MESSAGE)
  })

  it('triggers immediate hard ban on clock override, untrusted script > 150 WPM, impossible 450+ WPM, or spoofed client payload', async () => {
    const clean = makeHuman305Trace(70)

    // 1. Monkey-patched Date.now clock override
    const origDateNow = Date.now
    Date.now = () => 1234567890
    try {
      const clockRes = validateResult(clean.run, { ...clean.telemetry, nativeClockOk: undefined })
      expect(clockRes.pass).toBe(false)
      expect(clockRes.severity).toBe('hard')
    } finally {
      Date.now = origDateNow
    }

    // 2. Untrusted synthetic events hitting > 150 WPM
    const untrustedRes = validateResult(
      { ...clean.run, netWpm: 165 },
      { ...clean.telemetry, untrustedEvents: 3, trustedKeydowns: 0 },
    )
    expect(untrustedRes.pass).toBe(false)
    expect(untrustedRes.severity).toBe('hard')

    // 3. Impossible > 450 WPM short run vs 395 WPM on long (>= 30s) run
    expect(validateResult({ ...clean.run, netWpm: 465, elapsedMs: 1800 }, clean.telemetry)).toMatchObject({
      pass: false,
      severity: 'hard',
    })
    expect(
      validateResult(
        { ...clean.run, netWpm: 395, elapsedMs: 32_000, wordCount: 40 },
        { ...clean.telemetry, perfElapsedMs: 32_000, dateElapsedMs: 32_000 },
      ),
    ).toMatchObject({ pass: false, severity: 'hard' })

    // 4. Client posts spoofed { wpm: 1000 } when characters/duration equal 100 WPM
    const backend = createInMemoryServerStore({
      userId: 'user-spoof',
      username: 'spoofer',
      moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    })
    const spoofRes = await processSubmitResult(
      {
        userId: 'user-spoof',
        runId: 'spoof-1000',
        mode: 'time 30s',
        durationMs: 18_000,
        correctChars: 150,
        wpm: 1000,
        expectedKeystrokes: 150,
        telemetry: { ...clean.telemetry, perfElapsedMs: 18_000, dateElapsedMs: 18_000, trustedKeydowns: 150 },
      },
      backend.serverAdapter,
    )
    expect(spoofRes.computed.netWpm).toBe(100)
    expect(spoofRes.status).toBe(422)
    expect(spoofRes.bannedNow).toBe(true)
    expect(spoofRes.moderation.banned).toBe(true)

    // Local storage escalation & reset guard
    localStorage.setItem('typero.username', 'spoofer')
    localStorage.setItem('typero.progress.v1', JSON.stringify({ peak: 100 }))
    const decision = applyModerationDecision(readModerationState(), { pass: false, reason: 'clock_override_detected', severity: 'hard', logs: [] }, { mode: 'type', wpm: 250 })
    expect(decision.bannedNow).toBe(true)
    expect(canResetAccount(decision.nextState)).toEqual({ ok: false, error: BANNED_RESET_MESSAGE })
    addToBlocklist({ username: 'spoofer' }, decision.nextState.banReason)
    expect(isIdentifierBlocklisted('SPOOFER')).toBe(true)
    expect(canUseUsername('spoofer', { ...decision.nextState, banned: false })).toEqual({ ok: false, error: BLOCKLIST_USERNAME_MESSAGE })
    expect(readBlocklist().length).toBeGreaterThanOrEqual(1)
    expect(localStorage.getItem(BLOCKLIST_KEY)).toBeTruthy()
  })

  it('allows QMK/steno local timing checks when lbOptOut=true while excluding user from leaderboards', async () => {
    setLbOptOut(true)
    expect(readModerationState().lbOptOut).toBe(true)
    expect(isLeaderboardEligible()).toBe(false)

    // QMK/steno burst with 0% overlap and uniform sub-10ms dwell fails normally, passes with lbOptOut
    const steno = makeBotTrace(240, 45)
    expect(detectBot(steno.run, { ...steno.telemetry, lbOptOut: false }).pass).toBe(false)
    expect(detectBot(steno.run, { ...steno.telemetry, lbOptOut: true }).pass).toBe(true)

    // Sanity limit (> 450 WPM) still rejected even when lbOptOut=true
    expect(
      validateResult({ ...steno.run, netWpm: 500 }, { ...steno.telemetry, lbOptOut: true }),
    ).toMatchObject({ pass: false, severity: 'hard' })

    const backend = createInMemoryServerStore({
      userId: 'user-steno',
      username: 'steno_pro',
      moderation: { banned: false, lbOptOut: true, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    })

    const res = await processSubmitResult(
      {
        userId: 'user-steno',
        runId: 'steno-run-1',
        mode: 'words 15',
        durationMs: steno.run.elapsedMs,
        correctChars: 45,
        expectedKeystrokes: 45,
        telemetry: steno.telemetry,
      },
      backend.serverAdapter,
    )
    expect(res.status).toBe(200)
    expect(res.ok).toBe(true)
    expect(res.saved).toBe(true)
    expect(res.leaderboardSaved).toBe(false)
    expect(res.result?.is_pb).toBe(true)
    expect(backend.getSavedScores()).toHaveLength(1)

    // Clean reset preserves blocklist while clearing unbanned progress
    localStorage.setItem('typero.progress.v1', JSON.stringify({ peak: 90 }))
    addToBlocklist({ username: 'previously_banned' }, 'test')
    setLbOptOut(false)
    expect(resetAccountData()).toEqual({ ok: true })
    expect(localStorage.getItem('typero.progress.v1')).toBeNull()
    expect(localStorage.getItem(MODERATION_KEY)).toBeTruthy()
    expect(isIdentifierBlocklisted('previously_banned')).toBe(true)
  })
})
