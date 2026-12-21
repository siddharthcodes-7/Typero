import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import {
  isIdentifierBlocklisted,
  MAX_NET_WPM,
  MODERATION_KEY,
  readModerationState,
  sanitizeUsername,
  signStorageKey,
  writeModerationState,
  type AnticheatStrikes,
  type TelemetrySnapshot,
} from '@/lib/antiCheat'
import { courseKey, type CourseProgress } from '@/lib/courseProgress'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

export interface CloudProfile {
  id: string
  username: string
  avatar_url: string | null
  banned: boolean
  ban_reason: string | null
  banned_at: string | null
  lb_opt_out: boolean
  anticheat_strikes: AnticheatStrikes
  settings: Record<string, unknown>
  learn_progress: Record<string, unknown>
  garage: Record<string, unknown>
  created_at?: string
}

export interface CloudTypingResult {
  id: string
  user_id: string
  mode: string
  submode: string
  wpm: number
  raw_wpm: number
  accuracy: number
  consistency: number
  chars: string | null
  duration_ms: number
  is_pb: boolean
  created_at: string
}

export interface VerifiedSubmissionInput {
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
  wpm?: number
  rawWpm?: number
  accuracy?: number
  telemetry: TelemetrySnapshot
}

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'offline'

interface AuthContextValue {
  configured: boolean
  loading: boolean
  signingIn: boolean
  user: User | null
  session: Session | null
  profile: CloudProfile | null
  cloudResults: CloudTypingResult[]
  syncStatus: SyncStatus
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  syncNow: () => Promise<void>
  refreshCloudResults: () => Promise<void>
  submitVerifiedResult: (input: VerifiedSubmissionInput) => Promise<{
    ok: boolean
    error?: string
    result?: CloudTypingResult
  } | null>
  updateCloudUsername: (nextUsername: string) => Promise<{ ok: boolean; error?: string }>
}

const AuthContext = createContext<AuthContextValue>({
  configured: isSupabaseConfigured,
  loading: false,
  signingIn: false,
  user: null,
  session: null,
  profile: null,
  cloudResults: [],
  syncStatus: 'guest',
  signInWithGoogle: async () => {},
  signOut: async () => {},
  syncNow: async () => {},
  refreshCloudResults: async () => {},
  submitVerifiedResult: async () => null,
  updateCloudUsername: async () => ({ ok: true }),
})

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback
  } catch {
    return fallback
  }
}

function collectLocalBundle() {
  const monkey = safeParseJson<Record<string, unknown>>(localStorage.getItem('typero.monkey.settings'), {})
  const ngram = safeParseJson<Record<string, unknown>>(localStorage.getItem('typero.ngram.v1'), {})
  const theme = localStorage.getItem('typero-theme') === 'light' ? 'light' : 'dark'
  const course = safeParseJson<CourseProgress>(localStorage.getItem(courseKey), {})
  const garage = safeParseJson<Record<string, unknown>>(localStorage.getItem('typero.garage.v1'), {})
  const progress = safeParseJson<{ peak?: number; days?: string[]; bestStreak?: number; wins?: Record<string, number> }>(
    localStorage.getItem('typero.progress.v1'),
    {},
  )
  const mod = readModerationState()

  return {
    settings: { monkey, ngram, theme },
    learn_progress: { course, ngram },
    garage: { items: garage, progress },
    lb_opt_out: mod.lbOptOut,
  }
}

function mergeCourseMaps(local: CourseProgress, remote: CourseProgress): CourseProgress {
  const merged: CourseProgress = { ...local }
  for (const [unitId, unit] of Object.entries(remote || {})) {
    if (!/^a[1-3]u(?:[1-9]|1[0-3])$/.test(unitId) || !unit || typeof unit !== 'object') continue
    const cur = merged[unitId] ?? { completed: 0, attempts: [] }
    const combinedAttempts = [...(cur.attempts ?? []), ...(unit.attempts ?? [])]
    const deduped = new Map<string, (typeof combinedAttempts)[number]>()
    for (const att of combinedAttempts) {
      if (!att) continue
      const key = att.id || `${att.task}-${att.wpm}-${att.accuracy}`
      const prev = deduped.get(key)
      if (!prev || (att.accuracy ?? 0) > (prev.accuracy ?? 0) || (att.wpm ?? 0) > (prev.wpm ?? 0)) {
        deduped.set(key, att)
      }
    }
    const attempts = Array.from(deduped.values())
    const legacyCompleted = Math.max(cur.legacyCompleted ?? 0, unit.legacyCompleted ?? 0)
    const doneTasks = new Set(attempts.map(a => a.task).filter(t => Number.isInteger(t)))
    merged[unitId] = {
      completed: Math.max(cur.completed ?? 0, unit.completed ?? 0, Math.min(15, legacyCompleted + doneTasks.size)),
      best: Math.max(cur.best ?? 0, unit.best ?? 0),
      legacyCompleted,
      attempts,
    }
  }
  return merged
}

function deriveInitialUsername(user: User): string {
  const stored = sanitizeUsername(localStorage.getItem('typero.username'))
  if (stored && !isIdentifierBlocklisted(stored)) return stored
  const metaName = sanitizeUsername(
    (user.user_metadata?.preferred_username as string | undefined) ||
      (user.user_metadata?.name as string | undefined)?.replace(/\s+/g, '_'),
  )
  if (metaName) return metaName
  const emailPrefix = sanitizeUsername(user.email?.split('@')[0])
  if (emailPrefix) return emailPrefix
  return `driver_${user.id.slice(0, 6)}`
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<CloudProfile | null>(null)
  const [cloudResults, setCloudResults] = useState<CloudTypingResult[]>([])
  const [loading, setLoading] = useState<boolean>(Boolean(supabase))
  const [signingIn, setSigningIn] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(supabase ? 'offline' : 'guest')
  const debounceRef = useRef<number | null>(null)
  const mergingRef = useRef(false)
  const mergedForUserRef = useRef<string | null>(null)

  const fetchResults = useCallback(async (uid: string) => {
    if (!supabase) return
    const { data } = await supabase
      .from('typing_results')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(500)
    if (Array.isArray(data)) setCloudResults(data as CloudTypingResult[])
  }, [])

  const mergeAndHydrateProfile = useCallback(
    async (activeSession: Session, showToast: boolean) => {
      if (!supabase || mergingRef.current) return
      mergingRef.current = true
      setSyncStatus('syncing')
      try {
        const uid = activeSession.user.id
        const local = collectLocalBundle()
        const avatarUrl =
          (activeSession.user.user_metadata?.avatar_url as string | undefined) ??
          (activeSession.user.user_metadata?.picture as string | undefined) ??
          null

        const { data: existing } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', uid)
          .maybeSingle()

        let remote = existing as CloudProfile | null
        if (!remote) {
          let candidateName = deriveInitialUsername(activeSession.user)
          const insertAttempt = await supabase
            .from('profiles')
            .insert({
              id: uid,
              username: candidateName,
              avatar_url: avatarUrl,
              lb_opt_out: local.lb_opt_out,
              settings: local.settings,
              learn_progress: local.learn_progress,
              garage: local.garage,
            })
            .select('*')
            .single()

          if (insertAttempt.error?.code === '23505') {
            candidateName = `${candidateName.slice(0, 18)}_${uid.slice(0, 4)}`
            const retry = await supabase
              .from('profiles')
              .insert({
                id: uid,
                username: candidateName,
                avatar_url: avatarUrl,
                lb_opt_out: local.lb_opt_out,
                settings: local.settings,
                learn_progress: local.learn_progress,
                garage: local.garage,
              })
              .select('*')
              .single()
            if (retry.data) remote = retry.data as CloudProfile
          } else if (insertAttempt.data) {
            remote = insertAttempt.data as CloudProfile
          } else if (insertAttempt.error) {
            // Possibly blocked on blocklist during registration
            if (/blocked|ban/i.test(insertAttempt.error.message)) {
              await supabase.auth.signOut()
              window.TyperoFeedback?.(insertAttempt.error.message)
              setSyncStatus('guest')
              return
            }
          }
        }

        if (!remote) {
          setSyncStatus('offline')
          return
        }

        // Merge local guest progress + remote cloud profile
        const remoteCourse = ((remote.learn_progress?.course as CourseProgress | undefined) ?? {}) as CourseProgress
        const mergedCourse = mergeCourseMaps(local.learn_progress.course, remoteCourse)
        const localProgress = local.garage.progress
        const remoteProgress = ((remote.garage?.progress as typeof localProgress | undefined) ?? {}) as typeof localProgress

        const mergedProgress = {
          days: Array.from(new Set([...(localProgress.days ?? []), ...(remoteProgress.days ?? [])])).sort(),
          peak: Math.min(MAX_NET_WPM, Math.max(Number(localProgress.peak) || 0, Number(remoteProgress.peak) || 0)),
          bestStreak: Math.max(Number(localProgress.bestStreak) || 0, Number(remoteProgress.bestStreak) || 0),
          wins: { ...(remoteProgress.wins ?? {}), ...(localProgress.wins ?? {}) },
        }
        const mergedGarage = { ...(remote.garage?.items as Record<string, unknown> | undefined), ...local.garage.items }
        const mergedSettings = {
          monkey: { ...(remote.settings?.monkey as Record<string, unknown> | undefined), ...local.settings.monkey },
          ngram: { ...(remote.settings?.ngram as Record<string, unknown> | undefined), ...local.settings.ngram },
          theme: local.settings.theme || (remote.settings?.theme as string) || 'dark',
        }
        const mergedOptOut = Boolean(remote.lb_opt_out || local.lb_opt_out)

        // Update localStorage mirrors cleanly
        if (Object.keys(mergedCourse).length > 0) {
          localStorage.setItem(courseKey, JSON.stringify(mergedCourse))
          signStorageKey(courseKey, mergedCourse)
        }
        if (Object.keys(mergedSettings.monkey).length > 0) {
          localStorage.setItem('typero.monkey.settings', JSON.stringify(mergedSettings.monkey))
        }
        if (Object.keys(mergedSettings.ngram).length > 0) {
          localStorage.setItem('typero.ngram.v1', JSON.stringify(mergedSettings.ngram))
        }
        localStorage.setItem('typero.progress.v1', JSON.stringify(mergedProgress))
        signStorageKey('typero.progress.v1', mergedProgress)
        if (Object.keys(mergedGarage).length > 0) {
          localStorage.setItem('typero.garage.v1', JSON.stringify(mergedGarage))
          signStorageKey('typero.garage.v1', mergedGarage)
        }

        const localMod = readModerationState()
        writeModerationState({
          banned: Boolean(remote.banned || localMod.banned),
          banReason: remote.ban_reason ?? localMod.banReason,
          bannedAt: remote.banned_at ? Date.parse(remote.banned_at) : localMod.bannedAt,
          lbOptOut: mergedOptOut,
          anticheatStrikes:
            (remote.anticheat_strikes?.logs?.length ?? 0) >= localMod.anticheatStrikes.logs.length
              ? remote.anticheat_strikes
              : localMod.anticheatStrikes,
        })

        if (!remote.banned && remote.username) {
          localStorage.setItem('typero.username', remote.username)
        }

        const { data: updated } = await supabase
          .from('profiles')
          .update({
            avatar_url: avatarUrl ?? remote.avatar_url,
            lb_opt_out: mergedOptOut,
            settings: mergedSettings,
            learn_progress: { ...remote.learn_progress, course: mergedCourse, ngram: mergedSettings.ngram },
            garage: { items: mergedGarage, progress: mergedProgress },
          })
          .eq('id', uid)
          .select('*')
          .single()

        setProfile((updated as CloudProfile | null) ?? remote)
        await fetchResults(uid)
        window.dispatchEvent(new CustomEvent('typero:save', { detail: courseKey }))
        setSyncStatus('synced')
        if (showToast) window.TyperoFeedback?.('Signed in with Google — progress synced.')
      } catch {
        setSyncStatus('offline')
      } finally {
        mergingRef.current = false
      }
    },
    [fetchResults],
  )

  const syncNow = useCallback(async () => {
    if (!supabase || !session?.user) return
    await mergeAndHydrateProfile(session, false)
  }, [session, mergeAndHydrateProfile])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      setSyncStatus('guest')
      return
    }

    let alive = true
    // Strip stale OAuth error params safely if user cancelled Google consent flow
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('error') || url.searchParams.has('error_description')) {
        url.searchParams.delete('error')
        url.searchParams.delete('error_code')
        url.searchParams.delete('error_description')
        history.replaceState(history.state, '', url.href)
      }
    } catch {}
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      const s = data.session ?? null
      setSession(s)
      setUser(s?.user ?? null)
      setLoading(false)
      if (s?.user) {
        mergedForUserRef.current = s.user.id
        void mergeAndHydrateProfile(s, false)
      } else {
        setSyncStatus('guest')
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return
      setSigningIn(false)
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      if (nextSession?.user) {
        const isFreshSignIn = event === 'SIGNED_IN' && mergedForUserRef.current !== nextSession.user.id
        mergedForUserRef.current = nextSession.user.id
        void mergeAndHydrateProfile(nextSession, isFreshSignIn)
      } else {
        mergedForUserRef.current = null
        setProfile(null)
        setCloudResults([])
        setSyncStatus('guest')
      }
    })

    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [mergeAndHydrateProfile])

  // Debounced background cloud sync whenever local settings, course, garage, or lbOptOut change
  useEffect(() => {
    if (!supabase || !session?.user) return

    const watchKeys = new Set([
      courseKey,
      'typero.progress.v1',
      'typero.garage.v1',
      'typero.monkey.settings',
      'typero.ngram.v1',
      MODERATION_KEY,
    ])

    const scheduleSync = () => {
      if (mergingRef.current) return
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
      debounceRef.current = window.setTimeout(() => {
        void mergeAndHydrateProfile(session, false)
      }, 900)
    }

    const onSave = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail
      if (!detail || watchKeys.has(detail)) scheduleSync()
    }

    window.addEventListener('typero:save', onSave)
    window.addEventListener('typero:theme', scheduleSync)
    return () => {
      window.removeEventListener('typero:save', onSave)
      window.removeEventListener('typero:theme', scheduleSync)
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
    }
  }, [session, mergeAndHydrateProfile])

  const signInWithGoogle = useCallback(async () => {
    if (!supabase || signingIn) return
    setSigningIn(true)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
      })
      if (error) {
        setSigningIn(false)
        window.TyperoFeedback?.(error.message)
      }
    } catch {
      setSigningIn(false)
    }
  }, [signingIn])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
    setCloudResults([])
    setSyncStatus('guest')
    window.TyperoFeedback?.('Signed out — continuing in Guest Mode.')
  }, [])

  const submitVerifiedResult = useCallback(
    async (input: VerifiedSubmissionInput) => {
      if (!supabase || !session?.access_token) return null
      try {
        const res = await fetch('/api/submit-result', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(input),
        })
        const data = (await res.json()) as {
          ok: boolean
          error?: string
          result?: CloudTypingResult
          moderation?: {
            banned: boolean
            banReason?: string
            bannedAt?: number
            lbOptOut: boolean
            anticheatStrikes: AnticheatStrikes
          }
        }
        if (data.moderation) writeModerationState(data.moderation)
        if (data.result) {
          setCloudResults(prev => [data.result!, ...prev.filter(r => r.id !== data.result!.id)].slice(0, 500))
        }
        if (!data.ok && data.error) {
          window.TyperoFeedback?.(data.error)
        }
        return data
      } catch {
        return null
      }
    },
    [session],
  )

  const refreshCloudResults = useCallback(async () => {
    if (user) await fetchResults(user.id)
  }, [user, fetchResults])

  const updateCloudUsername = useCallback(
    async (nextUsername: string): Promise<{ ok: boolean; error?: string }> => {
      if (!supabase || !session?.access_token) return { ok: true }
      try {
        const res = await fetch('/api/account', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ type: 'rename', newUsername: nextUsername }),
        })
        const data = (await res.json()) as { ok: boolean; error?: string; username?: string }
        if (data.ok && data.username) {
          setProfile(prev => (prev ? { ...prev, username: data.username! } : prev))
        }
        return data
      } catch {
        return { ok: true }
      }
    },
    [session],
  )

  // Expose lightweight helper for script-driven modes (Type Practice / Learn WebGL / Race VS) when signed in
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.TyperoCloudSubmit = (payload: VerifiedSubmissionInput) => submitVerifiedResult(payload)
    return () => { delete w.TyperoCloudSubmit }
  }, [submitVerifiedResult])

  // Expose last 10 signed-in Race VS WPMs (oldest -> newest) for Nitro Type matchmaking
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.TyperoCloudRaceWpms = user
      ? cloudResults
          .filter(r => r.mode === 'race' && Number.isFinite(r.wpm) && r.wpm > 0)
          .slice(0, 10)
          .reverse()
          .map(r => r.wpm)
      : null
    window.dispatchEvent(new Event('typero:race-history'))
  }, [user, cloudResults])

  return (
    <AuthContext.Provider
      value={{
        configured: isSupabaseConfigured,
        loading,
        signingIn,
        user,
        session,
        profile,
        cloudResults,
        syncStatus,
        signInWithGoogle,
        signOut,
        syncNow,
        refreshCloudResults,
        submitVerifiedResult,
        updateCloudUsername,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
