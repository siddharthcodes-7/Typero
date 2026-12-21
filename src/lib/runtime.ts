import {
  sanitizeUsername,
  type AnticheatCheckResult,
  type AntiCheatVerdict,
  type ModerationState,
  type RunAuditInput,
  type RunMetricsInput,
  type TelemetrySnapshot,
} from '@/lib/antiCheat'
import * as nitroTypeEngine from '@/utils/nitroTypeEngine'
import snippets from '../../files/snippets.js?url'
import typing from '../../files/script.js?url'
import typingUI from '../../files/ui.js?url'
import curriculum from '../../files/data/course-curriculum.js?url'
import handRig from '../../files/hand-3d.js?url'
import handPractice from '../../files/hand-gesture.js?url'
import race from '../../files/race-vs.js?url'
import three from 'three/build/three.min.js?url'
import gsap from 'gsap/dist/gsap.min.js?url'

export type Route = 'type' | 'practice' | 'learn' | 'ngram' | 'race' | 'progress' | 'profile' | 'welcome'
export type Stats = { peak: number; streak: number; wins: number; bestStreak: number }
export type Result = {
  id: string
  wpm: number
  accuracy: number
  ms: number
  rawWpm?: number
  chars?: { correct: number; incorrect: number; extra: number; missed: number }
  time?: number
  consistency?: number
  mode?: string
  invalidated?: boolean
  invalidReason?: string
}
export type TyperoTelemetryRun = {
  keys: Record<string, { attempts: number; missed: number; latency: number; samples: number }>
  grams: Record<string, number>
  bins: { net?: number; raw?: number; errors?: number }[]
  previous: number
  errors: number
}
export type Reward = { id: string; group: string; label: string; color: string; rule: string; meets: (stats: Stats) => boolean }
export type Unit = { id: string; title: string; added?: string; tasks: { label: string; text: string }[] }
export type Achievement = { title: string; units: Unit[] }
export type Run = Result & { date: number; points?: { net: number; raw: number; errors: number }[] }

declare global {
  interface Window {
    TyperoSupercar: string
    TyperoProgress: {
      read: <T>(key: string, fallback: T) => T
      write: (key: string, value: unknown) => void
      start?: (mode?: string) => void
      record: (result: Result) => Result
      getStats: () => Stats
      registry: Reward[]
      selected: (group: string) => Reward | null
      equip: (group: string, id: string) => void
    }
    TyperoAnalytics: {
      session: () => TyperoTelemetryRun
      press: (run: TyperoTelemetryRun, target: string, correct: boolean, at: number, context?: string) => void
      sample: (run: TyperoTelemetryRun, elapsed: number, net: number, raw: number) => void
      finish: (run: TyperoTelemetryRun, result: Result) => Run
      consistency: (series: { net: number; raw: number; errors: number }[]) => number
      show: (data?: Run) => void
      weak: (includeBigrams?: boolean) => string[]
    }
    TyperoCloud: {
      mountAccount: (host: HTMLElement, editURL: string) => (() => void) | void
    }
    TyperoShare: {
      button: (result: Result) => HTMLButtonElement
      makeCard: (result: Result) => HTMLCanvasElement
    }
    TyperoCurriculum: Achievement[]
    TyperoHandPractice: {
      pause: () => void
      free: (enabled: boolean) => void
      load: (value: string, complete: (result: Result) => void) => void
    }
    TyperoFeedback?: (message: string) => void
    TyperoCloudSubmit?: (payload: {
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
    }) => Promise<unknown>
    TYPERO_SUPABASE?: { url?: string; anonKey?: string }
    TyperoAntiCheat?: {
      INVALIDATED_MESSAGE: string
      BOT_SAVE_FAILED_MESSAGE: string
      BANNED_RESET_MESSAGE: string
      BANNED_NOTICE_MESSAGE: string
      MAX_NET_WPM: number
      MAX_RAW_WPM: number
      isTrusted: (event: { isTrusted?: boolean } | null | undefined) => boolean
      isBulkInjection: (event: InputEvent) => boolean
      createSession: () => {
        start: () => void
        dispose: () => void
        markUntrusted: () => void
        markBulkInjection: () => void
        recordKeyDown: (event: KeyboardEvent) => boolean
        recordKeyUp: (event: KeyboardEvent) => void
        evaluate: (stats: RunAuditInput) => AntiCheatVerdict
      }
      validateResult: (run: RunMetricsInput, telemetry: TelemetrySnapshot) => AnticheatCheckResult
      detectBot: (run: RunMetricsInput, telemetry: TelemetrySnapshot) => AnticheatCheckResult
      readModeration: () => ModerationState
      setLbOptOut: (enabled: boolean) => ModerationState
      isLeaderboardEligible: (state?: ModerationState) => boolean
      canResetAccount: (state?: ModerationState) => { ok: boolean; error?: string }
      resetAccountData: () => { ok: boolean; error?: string }
      canUseUsername: (nextUsername: string, state?: ModerationState) => { ok: boolean; error?: string }
      isIdentifierBlocklisted: (identifier: string | null | undefined) => boolean
      signStorage: (key: string, payload: unknown) => void
      verifyStorageRaw: (key: string, rawJson: string | null) => boolean
      isPlausibleScore: (wpm: unknown, rawWpm?: unknown, accuracy?: unknown) => boolean
      sanitizeUsername: (raw: string | null | undefined, fallback?: string) => string
    }
    TyperoNitroEngine?: typeof nitroTypeEngine
    TyperoCloudRaceWpms?: number[] | null
  }
}

function script(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = src
    tag.onload = () => resolve()
    tag.onerror = () => reject(new Error('Unable to load ' + src))
    document.head.append(tag)
  })
}

export async function pageRuntime(route: Route) {
  if (route === 'progress') {
    window.TyperoAnalytics.show()
    return
  }
  if (route === 'practice') {
    await script(snippets)
    await script(typing)
    await script(typingUI)
  } else if (route === 'learn') {
    await Promise.all([script(snippets), script(three), script(gsap), script(curriculum)])
    await script(handRig)
    await script(handPractice)
  } else if (route === 'race') {
    window.TyperoNitroEngine = nitroTypeEngine
    await script(snippets)
    await script(race)
  } else if (route === 'profile') {
    await script(curriculum)
  }
}

export function getRoute(): Route {
  if (location.pathname === '/practice') return 'practice'
  if (location.pathname === '/learn/ngram') return 'ngram'
  if (location.pathname === '/learn' || location.pathname.endsWith('/hand-gesture.html')) return 'learn'
  if (location.pathname === '/race' || location.pathname.endsWith('/race-vs.html')) return 'race'
  if (location.pathname === '/profile') return 'profile'
  if (location.pathname === '/welcome' || location.pathname.endsWith('/welcome.html')) return 'welcome'
  if (location.pathname === '/progress' || location.hash === '#typero-analytics') return 'progress'
  if (new URLSearchParams(location.search).get('mode') === 'weak-keys') return 'practice'
  return 'type'
}

export const hrefs: Record<Route, string> = { type: '/', practice: '/practice', learn: '/learn', ngram: '/learn/ngram', race: '/race', progress: '/progress', profile: '/profile', welcome: '/welcome' }
export const readName = () => {
  try { return sanitizeUsername(localStorage.getItem('typero.username')) } catch { return '' }
}

export function welcomeURL(route: Route, edit = false) {
  const params = new URLSearchParams({ next: route })
  if (edit) params.set('edit', '1')
  const current = new URLSearchParams(location.search)
  for (const key of ['room', 'mode', 'practice']) {
    const value = current.get(key)
    if (value) params.set(key, value)
  }
  return '/welcome?' + params
}

export function welcomeDestination() {
  const params = new URLSearchParams(location.search)
  const next = params.get('next')?.replace(/^\.\//, '')
  if (next === 'race' || next === 'race-vs.html') {
    const room = params.get('room') ?? ''
    return '/race' + (/^[a-z]{4}$/i.test(room) ? '?room=' + room.toUpperCase() : '')
  }
  if (next === 'learn' || next === 'hand-gesture.html') return '/learn' + (params.get('practice') === 'free' ? '?practice=free' : '')
  if (next === 'progress' || params.get('view') === 'progress') return '/progress'
  if (next === 'profile') return '/profile'
  if (next === 'practice' || params.get('mode') === 'weak-keys') return '/practice' + (params.get('mode') === 'weak-keys' ? '?mode=weak-keys' : '')
  return '/'
}
