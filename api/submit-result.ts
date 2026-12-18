import { createClient } from '@supabase/supabase-js'
import {
  applyModerationDecision,
  BOT_SAVE_FAILED_MESSAGE,
  detectBot,
  filterMainThreadHiccups,
  median,
  recomputeRunMetrics,
  sanitizeUsername,
  sha256Hex,
  stdDev,
  validateResult,
  type AnticheatSeverity,
  type ModerationState,
  type TelemetrySnapshot,
} from '../src/lib/anticheat/index'

export const BANNED_SCORE_ERROR = 'Account is banned from saving verified scores'

export interface ServerAccountRecord {
  userId: string
  username: string
  email?: string
  oauthId?: string
  moderation: ModerationState
}

export interface SubmitResultPayload {
  userId: string
  runId?: string
  mode: string
  submode?: string
  durationMs: number
  correctChars: number
  incorrectChars?: number
  extraChars?: number
  typedChars?: number
  consistency?: number
  chars?: string
  wordCount?: number
  expectedKeystrokes?: number
  /** Client-submitted WPM (untrusted — always ignored in favor of server recomputation). */
  wpm?: number
  rawWpm?: number
  accuracy?: number
  telemetry: TelemetrySnapshot
}

export interface BlocklistRecord {
  email_hash?: string | null
  username_hash?: string | null
  reason?: string
}

export interface PersistedTypingResult {
  id: string
  user_id: string
  mode: string
  submode: string
  wpm: number
  raw_wpm: number
  accuracy: number
  consistency: number
  chars: string
  duration_ms: number
  is_pb: boolean
  created_at: string
}

export interface ServerStoreAdapter {
  getAccount: (userId: string) => Promise<ServerAccountRecord | null>
  saveAccount: (account: ServerAccountRecord) => Promise<void>
  hasBlocklistMatch: (hashes: string[]) => Promise<boolean>
  addBlocklistEntry: (entry: BlocklistRecord) => Promise<void>
  getPreviousBestWpm?: (userId: string, mode: string, submode: string) => Promise<number>
  saveScore: (score: {
    userId: string
    runId: string
    displayName: string
    mode: string
    submode: string
    wpm: number
    rawWpm: number
    accuracy: number
    consistency: number
    chars: string
    charCount: number
    durationMs: number
    isPb: boolean
  }) => Promise<PersistedTypingResult | void>
}

export interface SubmitResultResponse {
  status: number
  ok: boolean
  saved: boolean
  leaderboardSaved: boolean
  bannedNow: boolean
  computed: { netWpm: number; rawWpm: number; accuracy: number; elapsedMs: number }
  result?: PersistedTypingResult
  severity: AnticheatSeverity
  error?: string
  reason?: string
  moderation: ModerationState
}

const VALID_MODES = new Set(['type', 'practice', 'race', 'learn', 'ngram'])

export function normalizeModePair(rawMode: string, rawSubmode?: string): { mode: string; submode: string } {
  const cleanedMode = String(rawMode || 'type').trim()
  const lower = cleanedMode.toLowerCase()
  let mode = 'type'
  if (VALID_MODES.has(lower)) mode = lower
  else if (/race|lethal/i.test(lower)) mode = 'race'
  else if (/ngram/i.test(lower)) mode = 'ngram'
  else if (/hand|gesture|learn/i.test(lower)) mode = 'learn'
  else if (/^(python|javascript|js|c\+\+|cpp|java)\b/i.test(lower)) mode = 'practice'
  else if (/^(time|words|quote|zen|custom)\b/i.test(lower)) mode = 'type'

  const sub = String(rawSubmode || cleanedMode || 'standard').trim().slice(0, 80) || 'standard'
  return { mode, submode: sub }
}

/**
 * Authoritative server-side result verifier:
 * Recomputes WPM/accuracy from character counts + duration (ignoring spoofed client WPM),
 * enforces blocklist + ban state, runs validateResult/detectBot, updates strike escalation,
 * writes SHA-256 blocklist hashes on ban, computes is_pb, and persists verified typing_results.
 */
export async function processSubmitResult(
  payload: SubmitResultPayload,
  store: ServerStoreAdapter,
  now = Date.now(),
): Promise<SubmitResultResponse> {
  const account = await store.getAccount(payload.userId)
  if (!account) {
    return {
      status: 401,
      ok: false,
      saved: false,
      leaderboardSaved: false,
      bannedNow: false,
      computed: { netWpm: 0, rawWpm: 0, accuracy: 0, elapsedMs: 0 },
      severity: 'hard',
      error: 'Account record not found',
      moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
    }
  }

  const computed = recomputeRunMetrics({
    correctChars: payload.correctChars,
    incorrectChars: payload.incorrectChars,
    extraChars: payload.extraChars,
    typedChars: payload.typedChars,
    durationMs: payload.durationMs,
  })

  const idHashes = [account.username, account.email, account.oauthId]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(v => sha256Hex(v))

  const blocklisted = idHashes.length > 0 ? await store.hasBlocklistMatch(idHashes) : false
  if (account.moderation.banned || blocklisted) {
    const bannedMod: ModerationState = {
      ...account.moderation,
      banned: true,
      banReason: account.moderation.banReason ?? 'Account banned or blocklisted',
      bannedAt: account.moderation.bannedAt ?? now,
    }
    return {
      status: 403,
      ok: false,
      saved: false,
      leaderboardSaved: false,
      bannedNow: false,
      computed,
      severity: 'hard',
      error: BANNED_SCORE_ERROR,
      reason: 'account_banned',
      moderation: bannedMod,
    }
  }

  const correct = Math.max(0, Number(payload.correctChars) || 0)
  const incorrect = Math.max(0, Number(payload.incorrectChars) || 0)
  const extra = Math.max(0, Number(payload.extraChars) || 0)
  const charCount = Math.max(0, correct + incorrect + extra)

  const clientSpoofed =
    typeof payload.wpm === 'number' &&
    Number.isFinite(payload.wpm) &&
    payload.wpm > Math.max(450, computed.netWpm * 2 + 120)

  const { mode, submode } = normalizeModePair(payload.mode, payload.submode)
  const runInput = {
    mode: `${mode}:${submode}`,
    netWpm: computed.netWpm,
    rawWpm: computed.rawWpm,
    accuracy: computed.accuracy,
    elapsedMs: computed.elapsedMs,
    charCount,
    wordCount: payload.wordCount ?? charCount / 5,
    expectedKeystrokes: payload.expectedKeystrokes ?? charCount,
    payloadTampered: clientSpoofed,
  }

  const telemetry: TelemetrySnapshot = {
    ...payload.telemetry,
    lbOptOut: account.moderation.lbOptOut,
  }

  const stage1 = validateResult(runInput, telemetry)
  const check = stage1.pass ? detectBot(runInput, telemetry) : stage1

  const { cleaned } = filterMainThreadHiccups(telemetry.keySpacing)
  const { nextState, bannedNow } = applyModerationDecision(account.moderation, check, {
    mode: `${mode} · ${submode}`,
    wpm: computed.netWpm,
    medianDwellMs: median(telemetry.keyDuration),
    spacingStdDev: stdDev(cleaned),
    now,
  })

  if (nextState !== account.moderation) {
    await store.saveAccount({ ...account, moderation: nextState })
  }

  if (bannedNow) {
    await store.addBlocklistEntry({
      email_hash: account.email ? sha256Hex(account.email) : null,
      username_hash: account.username ? sha256Hex(account.username) : null,
      reason: nextState.banReason,
    })
  }

  if (!check.pass) {
    return {
      status: 422,
      ok: false,
      saved: false,
      leaderboardSaved: false,
      bannedNow,
      computed,
      severity: check.severity,
      error: BOT_SAVE_FAILED_MESSAGE,
      reason: check.reason,
      moderation: nextState,
    }
  }

  const displayName = sanitizeUsername(account.username, 'driver')
  const consistency = Math.min(100, Math.max(0, Math.round(Number(payload.consistency) || 0)))
  const charsText = String(payload.chars || `${correct}/${incorrect}/${extra}/0`).slice(0, 60)
  const prevBest = store.getPreviousBestWpm ? await store.getPreviousBestWpm(account.userId, mode, submode) : 0
  const isPb = computed.netWpm > prevBest

  const inserted = await store.saveScore({
    userId: account.userId,
    runId: String(payload.runId || `${now}`).slice(0, 100),
    displayName,
    mode,
    submode,
    wpm: computed.netWpm,
    rawWpm: computed.rawWpm,
    accuracy: computed.accuracy,
    consistency,
    chars: charsText,
    charCount,
    durationMs: computed.elapsedMs,
    isPb,
  })

  const fallbackRow: PersistedTypingResult = inserted ?? {
    id: String(payload.runId || `${now}`),
    user_id: account.userId,
    mode,
    submode,
    wpm: computed.netWpm,
    raw_wpm: computed.rawWpm,
    accuracy: computed.accuracy,
    consistency,
    chars: charsText,
    duration_ms: computed.elapsedMs,
    is_pb: isPb,
    created_at: new Date(now).toISOString(),
  }

  return {
    status: 200,
    ok: true,
    saved: true,
    leaderboardSaved: !nextState.lbOptOut,
    bannedNow: false,
    computed,
    result: fallbackRow,
    severity: 'none',
    moderation: nextState,
  }
}

export async function POST(request: Request): Promise<Response> {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    return Response.json({ ok: false, error: 'Server verification backend not configured in this environment' }, { status: 503 })
  }

  const jwt = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!jwt) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authErr } = await admin.auth.getUser(jwt)
  if (authErr || !authData?.user) {
    return Response.json({ ok: false, error: 'Invalid session' }, { status: 401 })
  }

  const user = authData.user
  const payload = (await request.json()) as Omit<SubmitResultPayload, 'userId'>

  const store: ServerStoreAdapter = {
    async getAccount(userId) {
      const { data } = await admin
        .from('profiles')
        .select('id, username, banned, ban_reason, banned_at, lb_opt_out, anticheat_strikes')
        .eq('id', userId)
        .maybeSingle()

      if (!data) {
        const fallbackName = sanitizeUsername(
          (user.user_metadata?.preferred_username as string | undefined) || user.email?.split('@')[0],
          `driver_${userId.slice(0, 6)}`,
        )
        return {
          userId,
          username: fallbackName,
          email: user.email,
          moderation: { banned: false, lbOptOut: false, anticheatStrikes: { count: 0, lastStrikeAt: 0, logs: [] } },
        }
      }

      return {
        userId,
        username: data.username,
        email: user.email,
        moderation: {
          banned: Boolean(data.banned),
          banReason: data.ban_reason ?? undefined,
          bannedAt: data.banned_at ? Date.parse(data.banned_at) : undefined,
          lbOptOut: Boolean(data.lb_opt_out),
          anticheatStrikes: (data.anticheat_strikes as ModerationState['anticheatStrikes']) ?? {
            count: 0,
            lastStrikeAt: 0,
            logs: [],
          },
        },
      }
    },
    async saveAccount(acc) {
      await admin
        .from('profiles')
        .upsert(
          {
            id: acc.userId,
            username: sanitizeUsername(acc.username, `driver_${acc.userId.slice(0, 6)}`),
            banned: acc.moderation.banned,
            ban_reason: acc.moderation.banReason ?? null,
            banned_at: acc.moderation.bannedAt ? new Date(acc.moderation.bannedAt).toISOString() : null,
            lb_opt_out: acc.moderation.lbOptOut,
            anticheat_strikes: acc.moderation.anticheatStrikes,
          },
          { onConflict: 'id' },
        )
    },
    async hasBlocklistMatch(hashes) {
      if (!hashes.length) return false
      const { data } = await admin
        .from('blocklist')
        .select('id')
        .or(`email_hash.in.(${hashes.join(',')}),username_hash.in.(${hashes.join(',')})`)
        .limit(1)
      return Boolean(data && data.length > 0)
    },
    async addBlocklistEntry(entry) {
      if (!entry.email_hash && !entry.username_hash) return
      await admin.from('blocklist').upsert(
        {
          email_hash: entry.email_hash ?? null,
          username_hash: entry.username_hash ?? null,
          reason: entry.reason ?? null,
        },
        { onConflict: 'email_hash' },
      )
    },
    async getPreviousBestWpm(userId, mode, submode) {
      const { data } = await admin
        .from('typing_results')
        .select('wpm')
        .eq('user_id', userId)
        .eq('mode', mode)
        .eq('submode', submode)
        .order('wpm', { ascending: false })
        .limit(1)
        .maybeSingle()
      return Number(data?.wpm) || 0
    },
    async saveScore(score) {
      const { data } = await admin
        .from('typing_results')
        .insert({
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
        })
        .select()
        .single()
      return (data as PersistedTypingResult | null) ?? undefined
    },
  }

  const outcome = await processSubmitResult({ ...payload, userId: user.id }, store)
  return Response.json(outcome, { status: outcome.status })
}
