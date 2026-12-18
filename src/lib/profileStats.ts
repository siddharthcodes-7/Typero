import { escapeCsvFormula, isPlausibleScore, readModerationState, sanitizeUsername, verifyStorageRaw, type ModerationState } from '@/lib/antiCheat'
import { summarizeUnit, type CourseProgress } from '@/lib/courseProgress'
import { readName, type Achievement, type Reward } from '@/lib/runtime'
import type { CloudTypingResult } from '@/context/AuthContext'

export type ProfileMode = 'type' | 'code' | 'race' | 'learn'
export type ModeFilter = 'all' | ProfileMode
export type DateRangeKey = 'day' | 'week' | 'month' | 'quarter' | 'all'

export interface CharBreakdown {
  correct: number
  incorrect: number
  extra: number
  missed: number
}

export interface ProfileSession {
  id: string
  mode: ProfileMode
  submode: string
  details: string
  pbKey: string
  wpm: number
  rawWpm: number
  accuracy: number
  consistency: number
  durationMs: number
  chars?: CharBreakdown
  charsText: string
  date: number
  isPb: boolean
  place?: number
  dnf?: boolean
  stars?: number
}

export interface TypePbSlot {
  bucket: number
  bestWpm: number | null
  accuracy: number | null
}

export interface CodeLangPb {
  lang: string
  bestWpm: number | null
  accuracy: number | null
  runs: number
}

export interface RaceSummaryStats {
  played: number
  wins: number
  winRate: number | null
  bestWpm: number | null
  avgWpm: number | null
  equippedCar: Reward | null
}

export interface LearnSummaryStats {
  completedTasks: number
  totalTasks: number
  starsEarned: number
  maxStars: number
  unitsCompleted: number
  totalUnits: number
  avgAccuracy: number | null
  weakKeys: string[]
}

export interface MetricStatsRow {
  highest: number | null
  average: number | null
  last10: number | null
}

export interface SummaryMetricsGrid {
  wpm: MetricStatsRow
  rawWpm: MetricStatsRow
  accuracy: MetricStatsRow
  consistency: MetricStatsRow
}

export interface ProfileSnapshot {
  username: string
  joinedAt: number
  streak: number
  bestStreak: number
  level: {
    level: number
    totalXp: number
    intoLevel: number
    nextLevelXp: number
    pct: number
  }
  headline: {
    sessionsStarted: number
    sessionsCompleted: number
    completionRate: number
    totalTimeMs: number
    estWordsTyped: number
  }
  typeTimePbs: TypePbSlot[]
  typeWordsPbs: TypePbSlot[]
  codePbs: CodeLangPb[]
  raceStats: RaceSummaryStats
  learnStats: LearnSummaryStats
  sessions: ProfileSession[]
  legacyDays: string[]
  moderation: ModerationState
}

export const TIME_BUCKETS = [15, 30, 60, 120] as const
export const WORDS_BUCKETS = [10, 25, 50, 100] as const
export const CODE_LANGUAGES = ['Python', 'JavaScript', 'C++', 'Java', 'Words'] as const

interface TelemetryRawRun {
  id: string
  date?: number
  wpm?: number
  rawWpm?: number
  accuracy?: number
  consistency?: number
  ms?: number
  mode?: string
  chars?: Partial<CharBreakdown>
  points?: { net?: number; raw?: number; errors?: number }[]
}

interface RaceHistoryRow {
  race: string
  player: string
  name: string
  wpm: number
  accuracy: number
  place: number
  date: number
  dnf?: boolean
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    if (!verifyStorageRaw(key, raw)) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function toFinite(n: unknown, fallback = 0): number {
  const v = Number(n)
  return Number.isFinite(v) ? v : fallback
}

function formatChars(chars?: Partial<CharBreakdown>): { obj?: CharBreakdown; text: string } {
  if (!chars || typeof chars.correct !== 'number') return { text: '—' }
  const obj: CharBreakdown = {
    correct: Math.max(0, Math.round(toFinite(chars.correct))),
    incorrect: Math.max(0, Math.round(toFinite(chars.incorrect))),
    extra: Math.max(0, Math.round(toFinite(chars.extra))),
    missed: Math.max(0, Math.round(toFinite(chars.missed))),
  }
  return { obj, text: `${obj.correct}/${obj.incorrect}/${obj.extra}/${obj.missed}` }
}

function deriveRawWpm(run: TelemetryRawRun, wpm: number, accuracy: number): number {
  if (typeof run.rawWpm === 'number' && Number.isFinite(run.rawWpm) && run.rawWpm >= 0) {
    return Math.round(run.rawWpm)
  }
  if (Array.isArray(run.points) && run.points.length > 0) {
    const vals = run.points.map(p => toFinite(p?.raw)).filter(v => v > 0)
    if (vals.length > 0) return Math.round(vals[vals.length - 1])
  }
  const accRatio = Math.max(0.45, Math.min(1, accuracy / 100))
  return Math.max(wpm, Math.round(wpm / accRatio))
}

function estimateDurationMs(ms: number | undefined, points: TelemetryRawRun['points'], wpm: number): number {
  if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) return Math.round(ms)
  if (Array.isArray(points) && points.length > 1) return (points.length - 1) * 1000
  return wpm > 0 ? 15000 : 1000
}

function normalizeCodeLang(raw: string): string {
  const lower = raw.trim().toLowerCase()
  if (lower === 'python') return 'Python'
  if (lower === 'javascript' || lower === 'js') return 'JavaScript'
  if (lower === 'c++' || lower === 'cpp') return 'C++'
  if (lower === 'java') return 'Java'
  if (lower === 'words') return 'Words'
  return raw.trim() || 'Code'
}

function classifyModeLabel(label: string): { mode: ProfileMode; submode: string; pbKey: string; details: string } {
  const clean = label.trim()
  if (/race\s*vs|lethal\s*race/i.test(clean)) {
    const lethal = /lethal/i.test(clean)
    const dnf = /dnf/i.test(clean)
    const langMatch = clean.match(/^(words|code)\b/i)
    const scope = langMatch ? langMatch[1].toLowerCase() : 'race'
    return {
      mode: 'race',
      submode: lethal ? 'Lethal' : 'Standard',
      pbKey: `race:${scope}`,
      details: dnf ? 'Lethal · DNF' : clean,
    }
  }
  if (/hand\s*gesture/i.test(clean)) {
    return {
      mode: 'learn',
      submode: 'Course',
      pbKey: 'learn:course',
      details: clean,
    }
  }
  const typeMatch = clean.match(/^(time|words|quote|zen|custom)\b(.*)$/i)
  if (typeMatch) {
    const sub = typeMatch[1].toLowerCase()
    let pbKey = `type:${sub}`
    if (sub === 'time') {
      const secs = clean.match(/^time\s+(\d+)s\b/i)?.[1]
      if (secs) pbKey = `type:time-${secs}`
    } else if (sub === 'words') {
      const cnt = clean.match(/^words\s+(\d+)\b/i)?.[1]
      if (cnt) pbKey = `type:words-${cnt}`
    }
    return { mode: 'type', submode: sub, pbKey, details: clean }
  }
  const codeMatch = clean.match(/^(python|javascript|c\+\+|java|words)\s*·\s*(.+)$/i)
  if (codeMatch) {
    const lang = normalizeCodeLang(codeMatch[1])
    return {
      mode: 'code',
      submode: lang,
      pbKey: `code:${lang}`,
      details: `${lang} · ${codeMatch[2].trim()}`,
    }
  }
  return { mode: 'code', submode: 'Custom', pbKey: 'code:custom', details: clean || 'Practice' }
}

function computeXpLevel(sessions: ProfileSession[], totalStars: number, wins: number) {
  let totalXp = totalStars * 25 + wins * 40
  for (const s of sessions) {
    const accFactor = Math.max(0.2, Math.min(1, s.accuracy / 100))
    const secs = s.durationMs / 1000
    totalXp += Math.max(15, Math.round(s.wpm * accFactor * 0.6 + secs * 0.8))
  }
  let level = 1
  let remaining = totalXp
  const reqFor = (lvl: number) => 150 + (lvl - 1) * 45
  while (remaining >= reqFor(level) && level < 999) {
    remaining -= reqFor(level)
    level += 1
  }
  const nextLevelXp = reqFor(level)
  return {
    level,
    totalXp,
    intoLevel: remaining,
    nextLevelXp,
    pct: Math.min(100, Math.round((remaining / Math.max(1, nextLevelXp)) * 100)),
  }
}

export function formatDurationHms(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const hrs = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  return [hrs, mins, secs].map(n => String(n).padStart(2, '0')).join(':')
}

export function buildProfileSnapshot(
  curriculumLoaded: boolean,
  cloudResults: CloudTypingResult[] = [],
  cloudModeration?: Partial<ModerationState>,
): ProfileSnapshot {
  const progressObj = window.TyperoProgress?.read<{
    peak?: number
    days?: string[]
    wins?: Record<string, number>
    bestStreak?: number
  }>('typero.progress.v1', {}) ?? {}

  const statsApi = window.TyperoProgress?.getStats?.() ?? { peak: 0, streak: 0, wins: 0, bestStreak: 0 }
  const profileSaved = readJson<{ name?: string; joinedAt?: number; updatedAt?: number }>('typero.profile.v1', {})
  const sessionCounters = readJson<{ joinedAt?: number; started?: number }>('typero.stats.v1', {})
  const telemetrySaved = readJson<{ runs?: TelemetryRawRun[] }>('typero.telemetry.v1', {})
  const courseSaved = readJson<CourseProgress>('typero.course.v1', {})
  const raceHistory = readJson<RaceHistoryRow[]>('typero.race.history', [])

  const username = sanitizeUsername(readName() || profileSaved.name, 'driver') || 'driver'
  const rawTelemetry = Array.isArray(telemetrySaved.runs) ? telemetrySaved.runs : []
  const raceRowById = new Map<string, RaceHistoryRow>()
  const ownRaces = raceHistory.filter(row => row && typeof row.date === 'number' && isPlausibleScore(row.wpm, undefined, row.accuracy))
  for (const r of ownRaces) {
    raceRowById.set(`${r.race}-${r.player}`, r)
  }

  const normalized: ProfileSession[] = []
  const seenIds = new Set<string>()
  const seenTimestamps = new Set<number>()

  for (const run of rawTelemetry) {
    if (!run || !run.id || !isPlausibleScore(run.wpm, run.rawWpm, run.accuracy)) continue
    const wpm = Math.max(0, Math.round(toFinite(run.wpm)))
    const accuracy = Math.max(0, Math.min(100, Math.round(toFinite(run.accuracy, 100))))
    const consistency = Math.max(0, Math.min(100, Math.round(toFinite(run.consistency, 100))))
    const date = Math.round(toFinite(run.date, Date.now()))
    const durationMs = estimateDurationMs(run.ms, run.points, wpm)
    const rawWpm = deriveRawWpm(run, wpm, accuracy)
    const charsInfo = formatChars(run.chars)
    const cls = classifyModeLabel(run.mode || '')
    const linkedRace = raceRowById.get(run.id)
    const placeLabel = linkedRace ? (linkedRace.dnf ? 'DNF' : `${linkedRace.place}${['st', 'nd', 'rd'][linkedRace.place - 1] ?? 'th'}`) : undefined

    seenIds.add(run.id)
    seenTimestamps.add(date)

    normalized.push({
      id: run.id,
      mode: cls.mode,
      submode: cls.submode,
      details: linkedRace ? `${cls.details} · ${placeLabel}` : cls.details,
      pbKey: cls.pbKey,
      wpm,
      rawWpm,
      accuracy,
      consistency,
      durationMs,
      chars: charsInfo.obj,
      charsText: charsInfo.text,
      date,
      isPb: false,
      place: linkedRace?.place,
      dnf: linkedRace?.dnf,
    })
  }

  // Merge Course attempts cleanly without duplicating existing telemetry entries
  const curriculum: Achievement[] = curriculumLoaded && Array.isArray(window.TyperoCurriculum)
    ? window.TyperoCurriculum
    : []
  const unitTitleMap = new Map<string, string>()
  curriculum.forEach((group, gIdx) => {
    group.units.forEach((u, uIdx) => {
      unitTitleMap.set(u.id, `Unit ${gIdx === 0 ? uIdx + 1 : `${gIdx + 1}.${uIdx + 1}`} · ${u.title}`)
    })
  })

  for (const [unitId, unitData] of Object.entries(courseSaved)) {
    const attempts = Array.isArray(unitData?.attempts) ? unitData.attempts : []
    for (const att of attempts) {
      if (!att || typeof att.wpm !== 'number' || !isPlausibleScore(att.wpm, undefined, att.accuracy)) continue
      const attDate = Math.round(toFinite(att.time, Date.now()))
      const existing = normalized.find(
        s => s.id === att.id || (s.mode === 'learn' && Math.abs(s.date - attDate) < 3500 && s.wpm === Math.round(att.wpm)),
      )
      const label = unitTitleMap.get(unitId) ?? unitId
      const taskLabel = typeof att.task === 'number' ? `Task ${att.task + 1}` : 'Task'
      if (existing) {
        existing.stars = att.stars
        existing.details = `${label} · ${taskLabel}`
        existing.pbKey = `learn:${unitId}`
      } else if (att.id && !seenIds.has(att.id)) {
        seenIds.add(att.id)
        const acc = Math.max(0, Math.min(100, Math.round(toFinite(att.accuracy, 100))))
        const wpm = Math.max(0, Math.round(toFinite(att.wpm)))
        normalized.push({
          id: att.id,
          mode: 'learn',
          submode: 'Course',
          details: `${label} · ${taskLabel}`,
          pbKey: `learn:${unitId}`,
          wpm,
          rawWpm: Math.max(wpm, Math.round(wpm / Math.max(0.45, acc / 100))),
          accuracy: acc,
          consistency: 100,
          durationMs: Math.max(1000, Math.round(toFinite(att.ms, 10000))),
          charsText: '—',
          date: attDate,
          isPb: false,
          stars: att.stars,
        })
      }
    }
  }

  // Merge historical race results if user ran outside recent 240 telemetry cap
  for (const r of ownRaces) {
    const syntheticId = `${r.race}-${r.player}`
    const matchByUser = r.name?.toLowerCase() === username.toLowerCase()
    if (!matchByUser) continue
    if (seenIds.has(syntheticId) || seenTimestamps.has(r.date)) continue
    const duplicateApprox = normalized.some(s => s.mode === 'race' && Math.abs(s.date - r.date) < 4000 && s.wpm === Math.round(r.wpm))
    if (duplicateApprox) continue
    seenIds.add(syntheticId)
    const placeText = r.dnf ? 'DNF' : `${r.place}${['st', 'nd', 'rd'][r.place - 1] ?? 'th'}`
    normalized.push({
      id: syntheticId,
      mode: 'race',
      submode: r.dnf ? 'Lethal' : 'Race VS',
      details: `Race · ${placeText}`,
      pbKey: 'race:words',
      wpm: Math.max(0, Math.round(r.wpm)),
      rawWpm: Math.max(0, Math.round(r.wpm / Math.max(0.45, (r.accuracy || 100) / 100))),
      accuracy: Math.max(0, Math.min(100, Math.round(r.accuracy))),
      consistency: 100,
      durationMs: Math.max(3000, Math.round((35 / Math.max(15, r.wpm)) * 60000)),
      charsText: '—',
      date: r.date,
      isPb: false,
      place: r.place,
      dnf: r.dnf,
    })
  }

  // Merge verified Supabase cloud typing_results when signed in without duplicating local telemetry
  for (const cr of cloudResults) {
    if (!cr || !isPlausibleScore(cr.wpm, cr.raw_wpm, cr.accuracy)) continue
    const crDate = Date.parse(cr.created_at) || Date.now()
    if (seenIds.has(cr.id)) continue
    const approxDup = normalized.some(
      s => Math.abs(s.date - crDate) < 4000 && Math.round(s.wpm) === Math.round(Number(cr.wpm)),
    )
    if (approxDup) continue
    seenIds.add(cr.id)
    const cls = classifyModeLabel(`${cr.mode} ${cr.submode}`)
    normalized.push({
      id: cr.id,
      mode: (['type', 'code', 'race', 'learn'].includes(cr.mode) ? cr.mode : cls.mode) as ProfileMode,
      submode: cr.submode || cls.submode,
      details: cr.submode || cls.details,
      pbKey: `${cr.mode}:${cr.submode}`,
      wpm: Math.round(Number(cr.wpm)),
      rawWpm: Math.round(Number(cr.raw_wpm)),
      accuracy: Math.min(100, Math.max(0, Math.round(Number(cr.accuracy)))),
      consistency: Math.min(100, Math.max(0, Math.round(Number(cr.consistency) || 100))),
      durationMs: Math.max(1000, Math.round(Number(cr.duration_ms) || 15000)),
      charsText: cr.chars || '—',
      date: crDate,
      isPb: Boolean(cr.is_pb),
    })
  }

  // Assign chronological Personal Bests (oldest -> newest)
  const ascending = [...normalized].sort((a, b) => a.date - b.date)
  const pbWatermarks = new Map<string, number>()
  for (const s of ascending) {
    if (s.dnf || s.wpm <= 0) continue
    const prev = pbWatermarks.get(s.pbKey) ?? 0
    if (s.wpm > prev) {
      s.isPb = true
      pbWatermarks.set(s.pbKey, s.wpm)
    }
  }

  // Sort newest first for display
  const sessions = [...ascending].sort((a, b) => b.date - a.date)

  // Compute PBs per bucket
  const computeBucketPbs = (buckets: readonly number[], prefix: string): TypePbSlot[] =>
    buckets.map(bucket => {
      const candidates = sessions.filter(s => s.pbKey === `${prefix}${bucket}` && s.wpm > 0)
      if (!candidates.length) return { bucket, bestWpm: null, accuracy: null }
      const best = candidates.reduce((top, cur) => (cur.wpm > top.wpm || (cur.wpm === top.wpm && cur.accuracy > top.accuracy) ? cur : top))
      return { bucket, bestWpm: best.wpm, accuracy: best.accuracy }
    })

  const codePbs: CodeLangPb[] = CODE_LANGUAGES.map(lang => {
    const candidates = sessions.filter(s => s.mode === 'code' && s.submode.toLowerCase() === lang.toLowerCase())
    if (!candidates.length) return { lang, bestWpm: null, accuracy: null, runs: 0 }
    const best = candidates.reduce((top, cur) => (cur.wpm > top.wpm || (cur.wpm === top.wpm && cur.accuracy > top.accuracy) ? cur : top))
    return { lang, bestWpm: best.wpm, accuracy: best.accuracy, runs: candidates.length }
  })

  // Race stats & Garage car
  const localRaceSessions = sessions.filter(s => s.mode === 'race')
  const matchedRaceRows = ownRaces.filter(r => r.name?.toLowerCase() === username.toLowerCase())
  const racePlayed = Math.max(localRaceSessions.length, matchedRaceRows.length)
  const firstPlaceWins = matchedRaceRows.length > 0
    ? matchedRaceRows.filter(r => r.place === 1 && !r.dnf).length
    : localRaceSessions.filter(s => s.place === 1 && !s.dnf).length
  const raceWpms = (matchedRaceRows.length > 0 ? matchedRaceRows.map(r => Math.round(r.wpm)) : localRaceSessions.map(s => s.wpm))
    .filter(v => Number.isFinite(v) && v >= 0)
  const bestRaceWpm = raceWpms.length ? Math.max(...raceWpms) : null
  const avgRaceWpm = raceWpms.length ? Math.round(raceWpms.reduce((a, b) => a + b, 0) / raceWpms.length) : null

  const raceStats: RaceSummaryStats = {
    played: racePlayed,
    wins: firstPlaceWins,
    winRate: racePlayed > 0 ? Math.round((firstPlaceWins / racePlayed) * 100) : null,
    bestWpm: bestRaceWpm,
    avgWpm: avgRaceWpm,
    equippedCar: window.TyperoProgress?.selected?.('car') ?? null,
  }

  // Learn stats (reusing summarizeUnit)
  let completedTasks = 0
  let totalTasks = 0
  let starsEarned = 0
  let maxStars = 0
  let unitsCompleted = 0
  const accValues: number[] = []

  for (const group of curriculum) {
    for (const unit of group.units) {
      const summary = summarizeUnit(unit, courseSaved[unit.id])
      totalTasks += unit.tasks.length
      completedTasks += summary.completed
      starsEarned += summary.stars
      maxStars += unit.tasks.length * 3
      if (summary.completed === unit.tasks.length) unitsCompleted += 1
      if (summary.averageAccuracy > 0) accValues.push(summary.averageAccuracy)
    }
  }

  if (curriculum.length === 0) {
    for (const unitData of Object.values(courseSaved)) {
      completedTasks += unitData.completed ?? 0
      const att = Array.isArray(unitData.attempts) ? unitData.attempts : []
      for (const a of att) {
        if (typeof a.accuracy === 'number') accValues.push(a.accuracy)
      }
    }
  }

  const weakKeys = (window.TyperoAnalytics?.weak?.(false) ?? [])
    .filter(k => /^[\x21-\x7e]$/.test(k))
    .slice(0, 6)

  const learnStats: LearnSummaryStats = {
    completedTasks,
    totalTasks: totalTasks || 435,
    starsEarned,
    maxStars: maxStars || 1305,
    unitsCompleted,
    totalUnits: curriculum.reduce((sum, g) => sum + g.units.length, 0) || 29,
    avgAccuracy: accValues.length ? Math.round(accValues.reduce((a, b) => a + b, 0) / accValues.length) : null,
    weakKeys,
  }

  const totalTimeMs = sessions.reduce((sum, s) => sum + s.durationMs, 0)
  const estWordsTyped = sessions.reduce((sum, s) => {
    const chars = s.chars?.correct ?? Math.round((s.wpm * (s.durationMs / 60000)) * 5)
    return sum + Math.max(0, Math.round(chars / 5))
  }, 0)

  const sessionsCompleted = sessions.length
  const sessionsStarted = Math.max(sessionsCompleted, Math.round(toFinite(sessionCounters.started)))
  const completionRate = sessionsStarted > 0 ? Math.min(100, Math.round((sessionsCompleted / sessionsStarted) * 100)) : 100

  const earliestSessionDate = ascending[0]?.date
  const joinedCandidates = [
    profileSaved.joinedAt,
    sessionCounters.joinedAt,
    profileSaved.updatedAt,
    earliestSessionDate,
  ].filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0)
  const joinedAt = joinedCandidates.length ? Math.min(...joinedCandidates) : Date.now()

  const localMod = readModerationState()
  const mergedMod: ModerationState = {
    banned: Boolean(localMod.banned || cloudModeration?.banned),
    banReason: cloudModeration?.banReason ?? localMod.banReason,
    bannedAt: cloudModeration?.bannedAt ?? localMod.bannedAt,
    lbOptOut: Boolean(localMod.lbOptOut || cloudModeration?.lbOptOut),
    anticheatStrikes:
      (cloudModeration?.anticheatStrikes?.logs?.length ?? 0) >= localMod.anticheatStrikes.logs.length &&
      cloudModeration?.anticheatStrikes
        ? cloudModeration.anticheatStrikes
        : localMod.anticheatStrikes,
  }

  return {
    username,
    joinedAt,
    streak: statsApi.streak || 0,
    bestStreak: statsApi.bestStreak || 0,
    level: computeXpLevel(sessions, starsEarned, Math.max(statsApi.wins || 0, firstPlaceWins)),
    headline: {
      sessionsStarted,
      sessionsCompleted,
      completionRate,
      totalTimeMs,
      estWordsTyped,
    },
    typeTimePbs: computeBucketPbs(TIME_BUCKETS, 'type:time-'),
    typeWordsPbs: computeBucketPbs(WORDS_BUCKETS, 'type:words-'),
    codePbs,
    raceStats,
    learnStats,
    sessions,
    legacyDays: Array.isArray(progressObj.days) ? progressObj.days : [],
    moderation: mergedMod,
  }
}

export function filterSessions(
  sessions: ProfileSession[],
  modeFilter: ModeFilter,
  range: DateRangeKey,
  nowMs = Date.now(),
): ProfileSession[] {
  const cutoffMs: Record<DateRangeKey, number> = {
    day: nowMs - 86_400_000,
    week: nowMs - 7 * 86_400_000,
    month: nowMs - 30 * 86_400_000,
    quarter: nowMs - 90 * 86_400_000,
    all: 0,
  }
  const minDate = cutoffMs[range]
  return sessions.filter(s => {
    if (modeFilter !== 'all' && s.mode !== modeFilter) return false
    if (s.date < minDate) return false
    return true
  })
}

function summarizeSeries(values: number[]): MetricStatsRow {
  if (!values.length) return { highest: null, average: null, last10: null }
  const highest = Math.max(...values)
  const average = Math.round(values.reduce((a, b) => a + b, 0) / values.length)
  const slice10 = values.slice(0, 10)
  const last10 = Math.round(slice10.reduce((a, b) => a + b, 0) / slice10.length)
  return { highest, average, last10 }
}

export function computeSummaryMetrics(filteredNewestFirst: ProfileSession[]): SummaryMetricsGrid {
  return {
    wpm: summarizeSeries(filteredNewestFirst.map(s => s.wpm)),
    rawWpm: summarizeSeries(filteredNewestFirst.map(s => s.rawWpm)),
    accuracy: summarizeSeries(filteredNewestFirst.map(s => s.accuracy)),
    consistency: summarizeSeries(filteredNewestFirst.map(s => s.consistency)),
  }
}

/**
 * Estimates WPM progression per cumulative hour spent typing (linear regression over chronological sessions).
 */
export function computeSpeedSlopePerHour(orderedOldestFirst: ProfileSession[]): number | null {
  if (orderedOldestFirst.length < 3) return null
  let cumHours = 0
  const points = orderedOldestFirst.map(s => {
    cumHours += s.durationMs / 3_600_000
    return { x: cumHours, y: s.wpm }
  })
  const n = points.length
  const meanX = points.reduce((a, p) => a + p.x, 0) / n
  const meanY = points.reduce((a, p) => a + p.y, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    const dx = p.x - meanX
    num += dx * (p.y - meanY)
    den += dx * dx
  }
  if (den < 1e-6) return null
  return Math.round((num / den) * 10) / 10
}

export interface HistogramBucket {
  label: string
  count: number
}

export function buildWpmHistogram(sessions: ProfileSession[]): HistogramBucket[] {
  const labels = ['0–9', '10–19', '20–29', '30–39', '40–49', '50–59', '60–69', '70–79', '80–89', '90–99', '100+']
  const counts = new Array<number>(labels.length).fill(0)
  for (const s of sessions) {
    const idx = Math.min(labels.length - 1, Math.max(0, Math.floor(s.wpm / 10)))
    counts[idx] += 1
  }
  return labels.map((label, i) => ({ label, count: counts[i] }))
}

export interface DailySeriesBar {
  dayKey: string
  label: string
  minutes: number
  avgWpm: number
  sessions: number
}

export function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export function buildDailySeries(sessionsNewestFirst: ProfileSession[], maxDays = 21): DailySeriesBar[] {
  const byDay = new Map<string, { label: string; ms: number; wpmSum: number; count: number; ts: number }>()
  for (const s of [...sessionsNewestFirst].reverse()) {
    const d = new Date(s.date)
    const key = dateKeyOf(d)
    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const cur = byDay.get(key) ?? { label, ms: 0, wpmSum: 0, count: 0, ts: d.getTime() }
    cur.ms += s.durationMs
    cur.wpmSum += s.wpm
    cur.count += 1
    byDay.set(key, cur)
  }
  return Array.from(byDay.entries())
    .sort((a, b) => a[1].ts - b[1].ts)
    .slice(-maxDays)
    .map(([dayKey, entry]) => ({
      dayKey,
      label: entry.label,
      minutes: Math.round((entry.ms / 60000) * 10) / 10,
      avgWpm: Math.round(entry.wpmSum / entry.count),
      sessions: entry.count,
    }))
}

export interface HeatmapDayCell {
  key: string
  dateLabel: string
  sessions: number
  minutes: number
  avgWpm: number | null
  level: 0 | 1 | 2 | 3 | 4
  inRange: boolean
}

export interface HeatmapGrid {
  weeks: HeatmapDayCell[][]
  monthLabels: { weekIdx: number; label: string }[]
  totalSessions: number
}

export function buildHeatmapGrid(
  sessions: ProfileSession[],
  legacyDays: string[],
  monthsCount: 6 | 12,
): HeatmapGrid {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const weekCount = monthsCount === 12 ? 52 : 26
  const endDay = new Date(today)
  endDay.setDate(endDay.getDate() + (6 - endDay.getDay()))

  const startDay = new Date(endDay)
  startDay.setDate(startDay.getDate() - weekCount * 7 + 1)

  const rangeStart = new Date(today)
  rangeStart.setMonth(rangeStart.getMonth() - monthsCount)
  rangeStart.setHours(0, 0, 0, 0)

  const agg = new Map<string, { sessions: number; ms: number; wpmSum: number }>()
  for (const dStr of legacyDays) {
    if (!agg.has(dStr)) agg.set(dStr, { sessions: 1, ms: 60000, wpmSum: 0 })
  }
  for (const s of sessions) {
    const key = dateKeyOf(new Date(s.date))
    const cur = agg.get(key) ?? { sessions: 0, ms: 0, wpmSum: 0 }
    cur.sessions += 1
    cur.ms += s.durationMs
    cur.wpmSum += s.wpm
    agg.set(key, cur)
  }

  // Only replace legacy placeholder 1 with exact session count if any session happened that day
  const exactCounts = new Map<string, { sessions: number; ms: number; wpmSum: number }>()
  for (const s of sessions) {
    const key = dateKeyOf(new Date(s.date))
    const cur = exactCounts.get(key) ?? { sessions: 0, ms: 0, wpmSum: 0 }
    cur.sessions += 1
    cur.ms += s.durationMs
    cur.wpmSum += s.wpm
    exactCounts.set(key, cur)
  }

  const weeks: HeatmapDayCell[][] = []
  const monthLabels: { weekIdx: number; label: string }[] = []
  let prevMonth = -1
  let totalSessions = 0

  const cursor = new Date(startDay)
  for (let w = 0; w < weekCount; w++) {
    const col: HeatmapDayCell[] = []
    for (let r = 0; r < 7; r++) {
      const d = new Date(cursor)
      const inRange = d >= rangeStart && d <= today
      const key = dateKeyOf(d)
      const exact = exactCounts.get(key)
      const hasLegacy = agg.has(key) && !exact
      const count = exact ? exact.sessions : hasLegacy ? 1 : 0
      const ms = exact ? exact.ms : hasLegacy ? 60000 : 0
      const avgWpm = exact && exact.sessions > 0 ? Math.round(exact.wpmSum / exact.sessions) : null
      if (inRange) totalSessions += count

      const level: 0 | 1 | 2 | 3 | 4 =
        count <= 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4

      if (r === 0 && inRange && d.getMonth() !== prevMonth) {
        prevMonth = d.getMonth()
        monthLabels.push({
          weekIdx: w,
          label: d.toLocaleDateString(undefined, { month: 'short' }),
        })
      }

      col.push({
        key,
        dateLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
        sessions: count,
        minutes: Math.round(ms / 60000),
        avgWpm,
        level: inRange ? level : 0,
        inRange,
      })
      cursor.setDate(cursor.getDate() + 1)
    }
    weeks.push(col)
  }

  return { weeks, monthLabels, totalSessions }
}

function csvCell(val: string | number): string {
  return escapeCsvFormula(val)
}

export function buildSessionsCsv(sessions: ProfileSession[]): string {
  const header = ['date', 'mode', 'submode', 'wpm', 'raw', 'accuracy', 'consistency', 'chars', 'duration'].join(',')
  const lines = sessions.map(s =>
    [
      new Date(s.date).toISOString(),
      s.mode,
      s.submode,
      s.wpm,
      s.rawWpm,
      s.accuracy,
      s.consistency,
      s.charsText,
      `${Math.max(1, Math.round(s.durationMs / 1000))}s`,
    ]
      .map(csvCell)
      .join(','),
  )
  return [header, ...lines].join('\n')
}
