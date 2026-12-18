import { createClient } from '@supabase/supabase-js'
import {
  BANNED_RESET_MESSAGE,
  BLOCKLIST_USERNAME_MESSAGE,
  sanitizeUsername,
  sha256Hex,
  type ModerationState,
} from '../src/lib/anticheat/index'
import type { ServerAccountRecord } from './submit-result'

export type AccountAction =
  | { type: 'reset'; userId: string }
  | { type: 'rename'; userId: string; newUsername: string }
  | { type: 'register'; username: string; email?: string; oauthId?: string }
  | { type: 'deleteAccount'; userId: string }

export interface AccountStoreAdapter {
  getAccount: (userId: string) => Promise<ServerAccountRecord | null>
  hasBlocklistMatch: (hashes: string[]) => Promise<boolean>
  clearAccountProgress: (userId: string) => Promise<void>
  updateUsername: (userId: string, username: string) => Promise<void>
  deleteAccountKeepBlocklist: (userId: string) => Promise<void>
}

export async function processAccountAction(
  action: AccountAction,
  store: AccountStoreAdapter,
): Promise<{ status: number; ok: boolean; error?: string; username?: string }> {
  if (action.type === 'register') {
    const clean = sanitizeUsername(action.username)
    if (!clean) {
      return { status: 400, ok: false, error: 'Enter 2–24 letters, numbers, dots, underscores or hyphens.' }
    }
    const hashes = [clean, action.email, action.oauthId]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map(v => sha256Hex(v))
    if (await store.hasBlocklistMatch(hashes)) {
      return { status: 403, ok: false, error: BLOCKLIST_USERNAME_MESSAGE }
    }
    return { status: 200, ok: true, username: clean }
  }

  const account = await store.getAccount(action.userId)
  if (!account) return { status: 404, ok: false, error: 'Account not found' }

  if (action.type === 'reset') {
    if (account.moderation.banned) {
      return { status: 403, ok: false, error: BANNED_RESET_MESSAGE }
    }
    await store.clearAccountProgress(action.userId)
    return { status: 200, ok: true }
  }

  if (action.type === 'rename') {
    if (account.moderation.banned) {
      return { status: 403, ok: false, error: BANNED_RESET_MESSAGE }
    }
    const clean = sanitizeUsername(action.newUsername)
    if (!clean) {
      return { status: 400, ok: false, error: 'Enter 2–24 letters, numbers, dots, underscores or hyphens.' }
    }
    if (await store.hasBlocklistMatch([sha256Hex(clean)])) {
      return { status: 403, ok: false, error: BLOCKLIST_USERNAME_MESSAGE }
    }
    await store.updateUsername(action.userId, clean)
    return { status: 200, ok: true, username: clean }
  }

  // Deletion clears profile & typing_results while preserving hashed rows in blocklist
  await store.deleteAccountKeepBlocklist(action.userId)
  return { status: 200, ok: true }
}

export async function POST(request: Request): Promise<Response> {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    return Response.json({ ok: false, error: 'Server account endpoint not configured' }, { status: 503 })
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const body = (await request.json()) as Partial<AccountAction> & { type: AccountAction['type'] }

  let authUserId = ''
  if (body.type !== 'register') {
    const jwt = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!jwt) return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    const { data, error } = await admin.auth.getUser(jwt)
    if (error || !data?.user) return Response.json({ ok: false, error: 'Invalid session' }, { status: 401 })
    authUserId = data.user.id
  }

  const store: AccountStoreAdapter = {
    async getAccount(userId) {
      const { data } = await admin
        .from('profiles')
        .select('id, username, banned, ban_reason, lb_opt_out, anticheat_strikes')
        .eq('id', userId)
        .maybeSingle()
      if (!data) return null
      return {
        userId,
        username: data.username,
        moderation: {
          banned: Boolean(data.banned),
          banReason: data.ban_reason ?? undefined,
          lbOptOut: Boolean(data.lb_opt_out),
          anticheatStrikes: (data.anticheat_strikes as ModerationState['anticheatStrikes']) ?? {
            count: 0,
            lastStrikeAt: 0,
            logs: [],
          },
        },
      }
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
    async clearAccountProgress(userId) {
      await admin.from('typing_results').delete().eq('user_id', userId)
      await admin.from('profiles').update({ settings: {}, learn_progress: {}, garage: {} }).eq('id', userId)
    },
    async updateUsername(userId, username) {
      await admin.from('profiles').update({ username }).eq('id', userId)
    },
    async deleteAccountKeepBlocklist(userId) {
      await admin.from('typing_results').delete().eq('user_id', userId)
      await admin.from('profiles').delete().eq('id', userId)
    },
  }

  const outcome = await processAccountAction({ ...body, userId: authUserId } as AccountAction, store)
  return Response.json(outcome, { status: outcome.status })
}
