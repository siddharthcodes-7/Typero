import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { GlassTabs } from '@/components/liquid-glass'
import { useAuth } from '@/context/AuthContext'
import { useTyperoTheme } from '@/context/ThemeContext'
import {
  CustomTextDialog,
  LanguagePickerDialog,
  NumberPromptDialog,
} from '@/components/monkey/MonkeyDialogs'
import { MonkeyKeyboard, normalizeKeyId } from '@/components/monkey/MonkeyKeyboard'
import { TypeCommandPalette, TypingSettings } from '@/components/monkey/TypingSettings'
import { AntiCheatSession, BOT_SAVE_FAILED_MESSAGE, isBulkInputInjection, isTrustedInputEvent } from '@/lib/antiCheat'
import { playTypeSound, unlockTypeAudio } from '@/lib/typeAudio'
import { prepareWords, stripAccents } from '@/lib/typingText'
import {
  commandPaletteShortcut, isCommandPaletteShortcut, readTypingPreferences, restartChord, restartShortcut,
  saveTypingPreferences, type TypingPreferences,
} from '@/lib/typingPreferences'
import {
  MonkeyResults,
  type MonkeyCompletedResult,
  type MonkeySamplePoint,
} from '@/components/monkey/MonkeyResults'
import {
  generateWords,
  getLanguageMeta,
  loadEnglishQuotes,
  loadLanguageWords,
  parseCustomWords,
  pickQuote,
  type MonkeyMode,
  type MonkeyQuote,
  type QuoteLengthGroup,
} from '@/lib/monkeytypeData'
import type { Run, TyperoTelemetryRun } from '@/lib/runtime'

const MODE_OPTIONS: { value: MonkeyMode; label: string }[] = [
  { value: 'time', label: 'time' },
  { value: 'words', label: 'words' },
  { value: 'quote', label: 'quote' },
  { value: 'zen', label: 'zen' },
  { value: 'custom', label: 'custom' },
]

const TIME_PRESETS = [15, 30, 60, 120] as const
const WORD_PRESETS = [10, 25, 50, 100] as const
const QUOTE_GROUPS: QuoteLengthGroup[] = ['all', 'short', 'medium', 'long', 'thicc']
const LINE_HEIGHT_PX = 53
const CARET_OFFSET_Y = 7
const CARET_DEFAULT_HEIGHT = 38
type RunPhase = 'idle' | 'typing' | 'done'

interface EngineState {
  phase: RunPhase
  startedAt: number
  wordStartedAt: number
  lastBurst: number
  keystrokes: number
  errorKeystrokes: number
  telemetry: TyperoTelemetryRun | null
  wordInputs: string[]
  wordIndex: number
  currentInput: string
  points: MonkeySamplePoint[]
}

function computeStats(
  state: EngineState,
  words: string[],
  mode: MonkeyMode,
  elapsedMs: number,
  includeLastAsCommitted = false,
) {
  const safeMs = Math.max(350, elapsedMs)
  const minutes = safeMs / 60000

  let correct = 0
  let incorrect = 0
  let extra = 0
  let missed = 0

  if (mode === 'zen') {
    const allInputs = [...state.wordInputs]
    if (state.currentInput.length > 0) allInputs[state.wordIndex] = state.currentInput
    for (let i = 0; i < allInputs.length; i++) {
      const typed = allInputs[i] ?? ''
      correct += typed.length
      if (i < allInputs.length - 1) correct += 1
    }
  } else {
    const lastIdx = state.wordIndex
    for (let i = 0; i <= lastIdx && i < words.length; i++) {
      const target = words[i] ?? ''
      const isCommitted = i < lastIdx || includeLastAsCommitted
      const typed = i < lastIdx ? (state.wordInputs[i] ?? '') : state.currentInput
      if (!isCommitted && typed.length === 0) continue

      const overlap = Math.min(target.length, typed.length)
      for (let c = 0; c < overlap; c++) {
        if (typed[c] === target[c]) correct += 1
        else incorrect += 1
      }
      if (typed.length > target.length) {
        extra += typed.length - target.length
      } else if (isCommitted && typed.length < target.length) {
        missed += target.length - typed.length
      }
      if (i < lastIdx && typed === target) {
        correct += 1
      }
    }
  }

  const rawChars = Math.max(correct + incorrect + extra, state.keystrokes)
  const wpm = correct / 5 / minutes
  const rawWpm = rawChars / 5 / minutes
  const accuracy =
    state.keystrokes > 0
      ? Math.max(0, Math.min(100, ((state.keystrokes - state.errorKeystrokes) / state.keystrokes) * 100))
      : 100

  return { wpm, rawWpm, accuracy, chars: { correct, incorrect, extra, missed } }
}

function glyphPosition(container: HTMLElement, wordIndex: number, character: number, size: number) {
  const word = container.querySelector<HTMLElement>(`[data-word="${wordIndex}"]`)
  if (!word) return null
  const box = container.getBoundingClientRect()
  const chars = word.querySelectorAll<HTMLElement>('[data-char]')
  const glyph = chars[character] ?? chars[chars.length - 1]
  const rect = (glyph ?? word).getBoundingClientRect()
  const height = glyph ? rect.height : Math.min(rect.height, size * 1.2)
  return {
    x: (glyph && character >= chars.length ? rect.right : rect.left) - box.left,
    y: rect.top - box.top + (rect.height - height) / 2,
    height,
    width: glyph ? rect.width : size * .6,
    wordX: word.getBoundingClientRect().left - box.left,
    rowY: word.offsetTop,
  }
}

function GlobeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  )
}

function ToolsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" strokeLinecap="round" />
    </svg>
  )
}

function KeyboardIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
      <path d="M6.5 9.5h1M10 9.5h1M13.5 9.5h1M17 9.5h1M7 14.5h10" strokeLinecap="round" />
    </svg>
  )
}

function RestartIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
      <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function MonkeyTypePage() {
  const { theme } = useTyperoTheme()
  const { user, submitVerifiedResult } = useAuth()
  const [preferences, setPreferences] = useState(readTypingPreferences)
  const { mode, duration: durationSeconds, wordCount, quoteGroup, punctuation, numbers, language: languageId,
    customText, britishEnglish, lazyMode, tapeMode, showAllLines, fontSize, readAhead, readAheadLead } = preferences
  const readAheadActive = readAhead && mode !== 'zen'
  const effectiveTape = readAheadActive ? 'word' : tapeMode
  const showKeyboard = preferences.keymapMode !== 'off'
  const patchPreferences = (patch: Partial<TypingPreferences>) => setPreferences(value => ({ ...value, ...patch }))

  const [words, setWords] = useState<string[]>([])
  const [activeQuote, setActiveQuote] = useState<MonkeyQuote | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string>('')

  const [phase, setPhase] = useState<RunPhase>('idle')
  const [wordIndex, setWordIndex] = useState<number>(0)
  const readAheadMaskActive = readAheadActive && wordIndex >= 1
  const [currentInput, setCurrentInput] = useState<string>('')
  const [wordInputs, setWordInputs] = useState<string[]>([])
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0)
  const [liveElapsed, setLiveElapsed] = useState(0)
  const [blockedChar, setBlockedChar] = useState('')
  const [capsLock, setCapsLock] = useState(false)
  const [completedResult, setCompletedResult] = useState<MonkeyCompletedResult | null>(null)

  const [focused, setFocused] = useState<boolean>(true)
  const [focusFaded, setFocusFaded] = useState<boolean>(false)
  const [tabPrimed, setTabPrimed] = useState<boolean>(false)
  const [pressedKey, setPressedKey] = useState<string | null>(null)

  const [langModalOpen, setLangModalOpen] = useState<boolean>(false)
  const [durationModalOpen, setDurationModalOpen] = useState<boolean>(false)
  const [wordsModalOpen, setWordsModalOpen] = useState<boolean>(false)
  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const [scrollOffset, setScrollOffset] = useState<number>(0)
  const [maskRect, setMaskRect] = useState<{ left: number; width: number } | null>(null)
  const [caretPos, setCaretPos] = useState({
    x: 0,
    y: CARET_OFFSET_Y,
    height: CARET_DEFAULT_HEIGHT,
    width: 16,
  })
  const [pacePos, setPacePos] = useState<{ x: number; y: number; height: number } | null>(null)

  const wordPoolRef = useRef<string[]>([])
  const lastQuoteIdRef = useRef<number | undefined>(undefined)
  const wordsRef = useRef<string[]>([])
  const stageRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const wordsContainerRef = useRef<HTMLDivElement>(null)
  const tabTimerRef = useRef<number | null>(null)
  const keyFlashTimerRef = useRef<number | null>(null)
  const lastSecondRecordedRef = useRef<number>(-1)
  const secondErrorsRef = useRef<number>(0)
  const buildId = useRef(0)
  const playedWarning = useRef(false)
  const resumeTypingClock = useRef<number | null>(null)
  const antiCheatRef = useRef<AntiCheatSession>(new AntiCheatSession())

  const engineRef = useRef<EngineState>({
    phase: 'idle',
    startedAt: 0,
    wordStartedAt: 0,
    lastBurst: 0,
    keystrokes: 0,
    errorKeystrokes: 0,
    telemetry: null,
    wordInputs: [],
    wordIndex: 0,
    currentInput: '',
    points: [],
  })

  const dialogOpen = langModalOpen || durationModalOpen || wordsModalOpen || customModalOpen || settingsOpen || paletteOpen
  const restart = restartShortcut(preferences)
  const paletteShortcut = restart === 'Esc' ? commandPaletteShortcut : 'Esc'
  const focusAfterDialog = () => viewportRef.current ?? stageRef.current?.querySelector<HTMLButtonElement>('button') ?? null

  useEffect(() => saveTypingPreferences(preferences), [preferences])
  const languageMeta = getLanguageMeta(languageId)

  const clearRunTimers = useCallback(() => {
    if (tabTimerRef.current !== null) {
      window.clearTimeout(tabTimerRef.current)
      tabTimerRef.current = null
    }
  }, [])

  const resetEngine = useCallback((nextWords: string[], quote: MonkeyQuote | null) => {
    wordsRef.current = nextWords
    antiCheatRef.current.dispose()
    setWords(nextWords)
    setActiveQuote(quote)
    lastSecondRecordedRef.current = -1
    secondErrorsRef.current = 0
    playedWarning.current = false
    resumeTypingClock.current = null
    engineRef.current = {
      phase: 'idle',
      startedAt: 0,
      wordStartedAt: 0,
      lastBurst: 0,
      keystrokes: 0,
      errorKeystrokes: 0,
      telemetry: null,
      wordInputs: [],
      wordIndex: 0,
      currentInput: '',
      points: [],
    }
    setPhase('idle')
    setWordIndex(0)
    setCurrentInput('')
    setWordInputs([])
    setElapsedSeconds(0)
    setLiveElapsed(0)
    setBlockedChar('')
    setPacePos(null)
    setCompletedResult(null)
    setFocusFaded(false)
    setTabPrimed(false)
    setScrollOffset(0)
    setCaretPos({ x: 0, y: CARET_OFFSET_Y, height: CARET_DEFAULT_HEIGHT, width: 16 })
    setFocused(true)
  }, [])

  const buildFreshTest = useCallback(async () => {
    const generation = ++buildId.current
    const load = (nextWords: string[], quote: MonkeyQuote | null) => {
      if (generation === buildId.current) resetEngine(prepareWords(nextWords, britishEnglish, lazyMode), quote)
    }
    setLoading(true)
    setLoadError('')
    try {
      if (mode === 'zen') {
        load([''], null)
        return
      }
      if (mode === 'custom') {
        load(parseCustomWords(customText), null)
        return
      }
      if (mode === 'quote') {
        const data = await loadEnglishQuotes()
        if (generation !== buildId.current) return
        const picked = pickQuote(data, quoteGroup, lastQuoteIdRef.current)
        lastQuoteIdRef.current = picked.id
        load(picked.text.trim().split(/\s+/), picked)
        return
      }

      const file = await loadLanguageWords(languageId)
      if (generation !== buildId.current) return
      wordPoolRef.current = file.words
      const targetCount = mode === 'words' ? wordCount : 80
      const generated = generateWords({
        pool: file.words,
        count: targetCount,
        punctuation,
        numbers,
        isFiniteSentence: mode === 'words',
      })
      load(generated, null)
    } catch (err) {
      if (generation === buildId.current) setLoadError(err instanceof Error ? err.message : 'Unable to load the word list.')
    } finally {
      if (generation === buildId.current) setLoading(false)
    }
  }, [mode, durationSeconds, wordCount, quoteGroup, languageId, punctuation, numbers, customText,
    britishEnglish, lazyMode, resetEngine])

  useEffect(() => {
    void buildFreshTest()
  }, [buildFreshTest])

  const completeTest = useCallback(
    (overrideElapsedMs?: number, includeFinalWord = true, reason?: string) => {
      const eng = engineRef.current
      if (eng.phase === 'done') return
      const nowMs = performance.now()
      const elapsedMs = overrideElapsedMs ?? Math.max(350, nowMs - eng.startedAt)
      eng.phase = 'done'

      const stats = computeStats(eng, wordsRef.current, mode, elapsedMs, includeFinalWord)
      const typedTotal = stats.chars.correct + stats.chars.incorrect + stats.chars.extra
      const modifierNotes = [punctuation ? 'punctuation' : '', numbers ? 'numbers' : ''].filter(Boolean).join(' · ')
      let testType = `${mode}`
      if (mode === 'time') testType = `time ${durationSeconds === 0 ? '∞' : durationSeconds + 's'} · ${languageMeta.label}${modifierNotes ? ' · ' + modifierNotes : ''}`
      else if (mode === 'words') testType = `words ${wordCount} · ${languageMeta.label}${modifierNotes ? ' · ' + modifierNotes : ''}`
      else if (mode === 'quote') testType = `quote ${quoteGroup} · english`
      else if (mode === 'zen') {
        const zenWordsCount = eng.wordInputs.length + (eng.currentInput.length > 0 ? 1 : 0)
        testType = `zen · ${zenWordsCount} words`
      } else if (mode === 'custom') {
        testType = `custom · ${wordsRef.current.length} words`
      }

      const verdict = antiCheatRef.current.evaluate({
        mode: testType,
        netWpm: stats.wpm,
        rawWpm: stats.rawWpm,
        accuracy: stats.accuracy,
        elapsedMs,
        charCount: typedTotal,
        wordCount: Math.max(eng.wordIndex + (eng.currentInput ? 1 : 0), typedTotal / 5),
        correctChars: stats.chars.correct,
        incorrectChars: stats.chars.incorrect,
        extraChars: stats.chars.extra,
        expectedKeystrokes: eng.keystrokes,
      })
      const failure = !verdict.valid
        ? undefined
        : reason ?? (
          preferences.minWpm === 'custom' && stats.wpm < preferences.minWpmValue ? `Minimum speed was ${preferences.minWpmValue} WPM.` :
          preferences.minAccuracy === 'custom' && stats.accuracy < preferences.minAccuracyValue
            ? `Minimum accuracy was ${preferences.minAccuracyValue}%.` : undefined
        )
      const finalSec = Math.max(1, Math.round(elapsedMs / 1000))
      const lastPoint = eng.points[eng.points.length - 1]
      const points: MonkeySamplePoint[] =
        !lastPoint || lastPoint.second < finalSec
          ? [...eng.points, { second: finalSec, net: Math.round(stats.wpm), raw: Math.round(stats.rawWpm), errors: secondErrorsRef.current }]
          : eng.points

      if (eng.telemetry) {
        window.TyperoAnalytics.sample(eng.telemetry, finalSec, stats.wpm, stats.rawWpm)
      }

      const consistency = window.TyperoAnalytics?.consistency
        ? window.TyperoAnalytics.consistency(points)
        : 100

      const runId = `monkey-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
      if (!verdict.valid) {
        if (!user) window.TyperoFeedback?.(verdict.message || BOT_SAVE_FAILED_MESSAGE)
      } else if (!failure) {
        const recorded = window.TyperoProgress.record({
          id: runId,
          wpm: Math.round(stats.wpm),
          rawWpm: Math.round(stats.rawWpm),
          accuracy: Math.round(stats.accuracy),
          ms: Math.round(elapsedMs),
          chars: stats.chars,
          mode: testType,
        })
        if (eng.telemetry) window.TyperoAnalytics.finish(eng.telemetry, recorded)
      }

      if (user && !failure) {
        void submitVerifiedResult({
          runId,
          mode: 'type',
          submode: testType,
          durationMs: Math.round(elapsedMs),
          correctChars: stats.chars.correct,
          incorrectChars: stats.chars.incorrect,
          extraChars: stats.chars.extra,
          typedChars: typedTotal,
          consistency,
          chars: `${stats.chars.correct}/${stats.chars.incorrect}/${stats.chars.extra}/${stats.chars.missed}`,
          wordCount: Math.max(eng.wordIndex + (eng.currentInput ? 1 : 0), typedTotal / 5),
          expectedKeystrokes: eng.keystrokes,
          wpm: Math.round(stats.wpm),
          rawWpm: Math.round(stats.rawWpm),
          accuracy: Math.round(stats.accuracy),
          telemetry: verdict.telemetry,
        })
      }

      setPhase('done')
      setFocusFaded(false)
      setTabPrimed(false)
      setCompletedResult({
        wpm: stats.wpm,
        rawWpm: stats.rawWpm,
        accuracy: stats.accuracy,
        consistency,
        elapsedMs,
        chars: stats.chars,
        testType,
        quoteSource: activeQuote?.source,
        points,
        failure,
        invalidated: !verdict.valid,
        invalidReason: !verdict.valid ? verdict.message || BOT_SAVE_FAILED_MESSAGE : undefined,
      })
    },
    [mode, durationSeconds, wordCount, quoteGroup, punctuation, numbers, languageMeta.label, activeQuote,
      preferences.minWpm, preferences.minWpmValue, preferences.minAccuracy, preferences.minAccuracyValue, user, submitVerifiedResult],
  )

  useLayoutEffect(() => {
    const eng = engineRef.current
    if (eng.phase !== 'typing') return
    if (dialogOpen) resumeTypingClock.current ??= performance.now()
    else if (resumeTypingClock.current !== null) {
      const pausedFor = performance.now() - resumeTypingClock.current
      eng.startedAt += pausedFor
      eng.wordStartedAt += pausedFor
      resumeTypingClock.current = null
    }
  }, [dialogOpen])

  const measureLive = preferences.liveWpm || preferences.liveAccuracy || preferences.liveBurst || preferences.paceCaret !== 'off'
  useEffect(() => {
    if (phase !== 'typing' || dialogOpen || loading) return
    const timer = window.setInterval(() => {
      const eng = engineRef.current
      if (eng.phase !== 'typing') return
      const elapsedMs = performance.now() - eng.startedAt
      const sec = Math.floor(elapsedMs / 1000)
      setElapsedSeconds(sec)
      if (measureLive) setLiveElapsed(elapsedMs)

      if (sec > lastSecondRecordedRef.current) {
        lastSecondRecordedRef.current = sec
        const stats = computeStats(eng, wordsRef.current, mode, Math.max(500, elapsedMs))
        const point: MonkeySamplePoint = {
          second: sec,
          net: Math.round(stats.wpm),
          raw: Math.round(stats.rawWpm),
          errors: secondErrorsRef.current,
        }
        eng.points.push(point)
        if (eng.telemetry) {
          window.TyperoAnalytics.sample(eng.telemetry, sec, stats.wpm, stats.rawWpm)
        }
        secondErrorsRef.current = 0
      }

      if (mode === 'time' && durationSeconds > 0) {
        const remaining = durationSeconds * 1000 - elapsedMs
        if (remaining <= 0) completeTest(durationSeconds * 1000, false)
        else if (!playedWarning.current && preferences.timeWarning !== 'off' && remaining <= parseInt(preferences.timeWarning) * 1000) {
          playedWarning.current = true
          playTypeSound('warning', preferences.soundVolume)
        }
      }
    }, 100)

    return () => window.clearInterval(timer)
  }, [phase, mode, durationSeconds, completeTest, dialogOpen, loading, measureLive, preferences.timeWarning, preferences.soundVolume])

  const appendTimeWordsIfNeeded = useCallback(
    (nextIndex: number) => {
      if (mode !== 'time') return
      if (wordsRef.current.length - nextIndex > 30) return
      const pool = wordPoolRef.current
      if (!pool.length) return
      const extra = generateWords({
        pool,
        count: 40,
        punctuation,
        numbers,
        previousLastWord: wordsRef.current[wordsRef.current.length - 1],
      })
      const merged = [...wordsRef.current, ...prepareWords(extra, britishEnglish, lazyMode)]
      wordsRef.current = merged
      setWords(merged)
    },
    [mode, punctuation, numbers, britishEnglish, lazyMode],
  )

  const syncEngineToReact = useCallback((eng: EngineState) => {
    setWordIndex(eng.wordIndex)
    setCurrentInput(eng.currentInput)
    setWordInputs([...eng.wordInputs])
  }, [])

  const applyPrintableKey = useCallback(
    (input: string) => {
      const eng = engineRef.current
      if (eng.phase === 'done' || loading || loadError) return
      const char = preferences.lazyMode ? stripAccents(input) : input
      if (!char) return
      if (char === ' ' && !eng.currentInput && (!preferences.strictSpace || mode === 'zen')) return

      const now = performance.now()
      if (eng.phase === 'idle') {
        if (mode === 'time' && preferences.timeWarning !== 'off' && preferences.soundVolume > 0) unlockTypeAudio()
        window.TyperoProgress.start?.('type')
        eng.phase = 'typing'
        eng.startedAt = now
        eng.wordStartedAt = now
        eng.telemetry = window.TyperoAnalytics.session()
        eng.points = []
        lastSecondRecordedRef.current = 0
        setPhase('typing')
      }

      setFocused(true)
      setFocusFaded(true)
      setTabPrimed(false)
      const word = wordsRef.current[eng.wordIndex] ?? ''
      const recordKey = (expected: string, correct: boolean, context?: string) => {
        eng.keystrokes++
        if (!correct) {
          eng.errorKeystrokes++
          secondErrorsRef.current++
        }
        if (eng.telemetry) window.TyperoAnalytics.press(eng.telemetry, expected || char, correct, now - eng.startedAt, context)
        const sound = correct || preferences.soundOnError === 'off' ? preferences.soundOnClick : preferences.soundOnError
        playTypeSound(sound, preferences.soundVolume)
      }

      if (char === ' ' && eng.currentInput.length > 0) {
        const correct = mode === 'zen' || eng.currentInput === word
        recordKey(' ', correct)
        if (!correct && preferences.difficulty !== 'normal') {
          completeTest(undefined, true, preferences.difficulty === 'expert'
            ? 'Expert mode ended on an incorrect word.' : 'Master mode ended on the first mistake.')
          return
        }
        if (!correct && preferences.stopOnError !== 'off') {
          setBlockedChar(' ')
          return
        }
        setBlockedChar('')
        eng.lastBurst = eng.currentInput.length * 12000 / Math.max(350, now - eng.wordStartedAt)
        eng.wordStartedAt = now
        eng.wordInputs[eng.wordIndex] = eng.currentInput
        eng.wordIndex++
        eng.currentInput = ''

        if (mode === 'zen') {
          const grown = [...wordsRef.current, '']
          wordsRef.current = grown
          setWords(grown)
        } else if (eng.wordIndex >= wordsRef.current.length) {
          syncEngineToReact(eng)
          completeTest(undefined, true)
          return
        } else appendTimeWordsIfNeeded(eng.wordIndex)

        syncEngineToReact(eng)
        return
      }

      if (mode !== 'zen' && eng.currentInput.length >= word.length + 12) return
      const position = eng.currentInput.length
      const expected = mode === 'zen' ? char : (word[position] ?? '')
      const correct = char === expected
      recordKey(expected, correct, position > 0 && expected ? word[position - 1] + expected : undefined)
      if (!correct && preferences.difficulty === 'master') {
        eng.currentInput += char
        completeTest(undefined, true, 'Master mode ended on the first mistake.')
        return
      }
      if (!correct && preferences.stopOnError === 'letter') {
        setBlockedChar(char)
        return
      }

      setBlockedChar('')
      if (!eng.currentInput) eng.wordStartedAt = now
      eng.currentInput += char
      if (mode === 'zen') {
        const updated = [...wordsRef.current]
        updated[eng.wordIndex] = eng.currentInput
        wordsRef.current = updated
        setWords(updated)
      }
      syncEngineToReact(eng)

      const correctWord = eng.currentInput === word
      const quickEnd = mode === 'words' && preferences.quickEnd &&
        (correctWord || preferences.stopOnError === 'off' && eng.currentInput.length === word.length)
      if (eng.wordIndex === wordsRef.current.length - 1 && (quickEnd || correctWord && (mode === 'quote' || mode === 'custom'))) {
        completeTest(undefined, true, !correctWord && preferences.difficulty === 'expert'
          ? 'Expert mode ended on an incorrect word.' : undefined)
      }
    },
    [loading, loadError, mode, preferences, syncEngineToReact, appendTimeWordsIfNeeded, completeTest],
  )

  const applyBackspace = useCallback(
    (wordErase: boolean) => {
      const eng = engineRef.current
      if (eng.phase === 'done' || loading || preferences.confidenceMode === 'max') return
      if (blockedChar) {
        setBlockedChar('')
        if (blockedChar !== ' ') return
      }

      setFocused(true)
      if (eng.phase === 'typing') setFocusFaded(true)

      if (eng.currentInput.length > 0) {
        eng.currentInput = wordErase ? '' : eng.currentInput.slice(0, -1)
        if (mode === 'zen') {
          const updated = [...wordsRef.current]
          updated[eng.wordIndex] = eng.currentInput
          wordsRef.current = updated
          setWords(updated)
        }
        syncEngineToReact(eng)
        return
      }

      if (eng.wordIndex > 0 && preferences.confidenceMode !== 'on') {
        const prevIdx = eng.wordIndex - 1
        const prevTyped = eng.wordInputs[prevIdx] ?? ''
        const prevTarget = wordsRef.current[prevIdx] ?? ''
        if (mode === 'zen' || preferences.freedomMode || prevTyped !== prevTarget) {
          eng.wordIndex = prevIdx
          eng.currentInput = wordErase ? '' : prevTyped
          eng.wordInputs = eng.wordInputs.slice(0, prevIdx)
          if (mode === 'zen') {
            const trimmed = wordsRef.current.slice(0, prevIdx + 1)
            trimmed[prevIdx] = eng.currentInput
            wordsRef.current = trimmed
            setWords(trimmed)
          }
          syncEngineToReact(eng)
        }
      }
    },
    [loading, mode, syncEngineToReact, blockedChar, preferences.confidenceMode, preferences.freedomMode],
  )

  const handleRepeatTest = useCallback(() => {
    resetEngine([...wordsRef.current], activeQuote)
  }, [resetEngine, activeQuote])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isTrustedInputEvent(event)) return
      if (dialogOpen || event.defaultPrevented || event.isComposing || document.querySelector('[data-typero-overlay][data-open], dialog[open]')) return
      const activeEl = document.activeElement as HTMLElement | null
      const targetEl = event.target as HTMLElement | null
      const isEditable = (el: HTMLElement | null) =>
        Boolean(el && (el.matches('input, textarea, select') || el.isContentEditable))
      if (isEditable(activeEl) || isEditable(targetEl)) {
        return
      }

      const norm = normalizeKeyId(event.key)
      setCapsLock(event.getModifierState('CapsLock'))
      setPressedKey(norm.id === 'shift' && event.code === 'ShiftRight' ? 'shiftright' : norm.id)
      if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current)
      keyFlashTimerRef.current = window.setTimeout(() => setPressedKey(null), 140)

      const inTypingSurface = activeEl === document.body || Boolean(activeEl && viewportRef.current?.contains(activeEl))
      const chord = restartChord(event)
      const usesSequence = restart === 'Tab + Enter'
      const completesSequence = usesSequence && tabPrimed && event.key === 'Enter' &&
        !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat
      const resultTab = usesSequence && chord === 'Tab' && engineRef.current.phase === 'done' && activeEl === document.body

      if ((inTypingSurface && (completesSequence || restart && chord === restart)) || resultTab) {
        event.preventDefault()
        void buildFreshTest()
        return
      }

      if (usesSequence && chord === 'Tab' && inTypingSurface && !tabPrimed) {
        event.preventDefault()
        setFocusFaded(false)
        setTabPrimed(true)
        clearRunTimers()
        tabTimerRef.current = window.setTimeout(() => setTabPrimed(false), 1800)
        return
      }

      if (tabPrimed) setTabPrimed(false)

      if (isCommandPaletteShortcut(chord) || chord === 'Esc' && restart !== 'Esc') {
        event.preventDefault()
        setFocusFaded(false)
        setPaletteOpen(true)
        return
      }

      if (event.key === 'Enter') {
        if ((event.shiftKey && (mode === 'zen' || (mode === 'time' && durationSeconds === 0))) && engineRef.current.phase === 'typing') {
          event.preventDefault()
          completeTest(undefined, true)
          return
        }
        return
      }

      if (event.key === 'Escape') {
        setFocusFaded(false)
        return
      }

      if (engineRef.current.phase === 'done') return

      if (targetEl && targetEl.closest('button, a, [role="radio"]')) {
        targetEl.blur()
      }

      if (event.key === 'Backspace') {
        event.preventDefault()
        antiCheatRef.current.recordKeyDown(event)
        applyBackspace(event.ctrlKey || event.metaKey || event.altKey)
        return
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        if (engineRef.current.phase === 'idle' && event.key === ' ' && !preferences.strictSpace && mode !== 'zen') return
        antiCheatRef.current.recordKeyDown(event)
        applyPrintableKey(event.key)
      }
    }

    function onKeyUp(event: KeyboardEvent) {
      if (isTrustedInputEvent(event)) antiCheatRef.current.recordKeyUp(event)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [dialogOpen, restart, tabPrimed, mode, durationSeconds, buildFreshTest, clearRunTimers, completeTest, applyBackspace, applyPrintableKey])

  useEffect(() => {
    if (!focusFaded) return
    const reveal = () => setFocusFaded(false)
    window.addEventListener('mousemove', reveal, { passive: true })
    return () => window.removeEventListener('mousemove', reveal)
  }, [focusFaded])

  useEffect(() => {
    if (dialogOpen && !settingsOpen) setFocused(false)
  }, [dialogOpen, settingsOpen])

  const measureCaretAndScroll = useCallback(() => {
    const container = wordsContainerRef.current
    if (!container || phase === 'done') return
    const position = glyphPosition(container, wordIndex, currentInput.length, fontSize)
    if (!position) return
    const lineHeight = parseFloat(getComputedStyle(container).lineHeight) || LINE_HEIGHT_PX
    const row = Math.round(position.rowY / lineHeight)
    const tapeTarget = effectiveTape === 'word' ? position.wordX : position.x
    const viewportWidth = container.parentElement?.clientWidth ?? 0
    const anchorRatio = readAheadActive ? 0.5 : preferences.tapeMargin / 100
    const nextScroll = effectiveTape !== 'off'
      ? Math.round(viewportWidth * anchorRatio - tapeTarget)
      : showAllLines ? 0 : -Math.max(0, (row - 1) * lineHeight)
    setScrollOffset(prev => (prev === nextScroll ? prev : nextScroll))
    setCaretPos(position)

    if (readAheadMaskActive) {
      const lastMaskedIdx = Math.min(wordsRef.current.length - 1, wordIndex + readAheadLead - 1)
      const firstMasked = container.querySelector<HTMLElement>(`[data-word="${wordIndex}"]`)
      const lastMasked = container.querySelector<HTMLElement>(`[data-word="${lastMaskedIdx}"]`)
      if (firstMasked && lastMasked) {
        const left = firstMasked.offsetLeft - 4
        const right = lastMasked.offsetLeft + lastMasked.offsetWidth + 4
        setMaskRect({ left, width: Math.max(16, right - left) })
      } else {
        setMaskRect(null)
      }
    } else {
      setMaskRect(prev => (prev === null ? null : null))
    }
  }, [wordIndex, currentInput, phase, fontSize, effectiveTape, readAheadActive, readAheadMaskActive, readAheadLead, showAllLines, preferences.tapeMargin, preferences.hideExtraLetters])

  useLayoutEffect(() => {
    measureCaretAndScroll()
  }, [measureCaretAndScroll, words])

  useEffect(() => {
    let cancelled = false
    const viewport = viewportRef.current
    const observer = viewport && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => measureCaretAndScroll())
      : null
    if (viewport && observer) observer.observe(viewport)
    void document.fonts?.ready.then(() => {
      if (!cancelled) measureCaretAndScroll()
    })
    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [measureCaretAndScroll])

  const paceWpm = useMemo(() => {
    if (preferences.paceCaret === 'off' || mode === 'zen') return 0
    if (preferences.paceCaret === 'custom') return preferences.paceWpm
    const runs = window.TyperoProgress.read<{ runs: Run[] }>('typero.telemetry.v1', {runs: []}).runs ?? []
    const speeds = runs.filter(run => run.id.startsWith('monkey-') && Number.isFinite(run.wpm)).map(run => run.wpm)
    if (!speeds.length) return 0
    return preferences.paceCaret === 'pb' ? Math.max(...speeds) : speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
  }, [preferences.paceCaret, preferences.paceWpm, mode, completedResult])

  useLayoutEffect(() => {
    const container = wordsContainerRef.current
    if (!container || !paceWpm || phase !== 'typing' || !words.length) {
      setPacePos(null)
      return
    }
    let character = Math.floor(liveElapsed * paceWpm / 12000)
    let word = 0
    while (word + 1 < words.length && character > words[word].length) {
      character -= words[word].length + 1
      word++
    }
    setPacePos(glyphPosition(container, word, Math.min(character, words[word].length), fontSize))
  }, [paceWpm, phase, liveElapsed, words, fontSize, tapeMode, preferences.maxLineWidth])

  const nextExpectedChar = useMemo(() => {
    if (phase === 'done' || mode === 'zen') return ''
    const target = words[wordIndex] ?? ''
    if (currentInput.length < target.length) return target[currentInput.length]
    return wordIndex < words.length - 1 || mode === 'words' && !preferences.quickEnd ? ' ' : ''
  }, [phase, mode, words, wordIndex, currentInput, preferences.quickEnd])

  const liveCounter = useMemo(() => {
    if (phase !== 'typing') return ''
    if (mode === 'time') {
      return durationSeconds > 0 ? String(Math.max(0, durationSeconds - elapsedSeconds)) : `${elapsedSeconds}s`
    }
    if (mode === 'zen') {
      return String(wordInputs.length + (currentInput.length > 0 ? 1 : 0))
    }
    return `${wordIndex}/${words.length}`
  }, [phase, mode, durationSeconds, elapsedSeconds, wordInputs.length, currentInput.length, wordIndex, words.length])

  const isCustomTimePreset = !TIME_PRESETS.includes(durationSeconds as (typeof TIME_PRESETS)[number])
  const isCustomWordPreset = !WORD_PRESETS.includes(wordCount as (typeof WORD_PRESETS)[number])
  const hasLiveMetrics = preferences.liveWpm || preferences.liveAccuracy || preferences.liveBurst
  const live = phase === 'typing' && hasLiveMetrics ? computeStats(engineRef.current, words, mode, liveElapsed) : null
  const formatMetric = (value: number) => preferences.decimalPlaces ? value.toFixed(2) : String(Math.round(value))
  const burstElapsed = liveElapsed - (engineRef.current.wordStartedAt - engineRef.current.startedAt)
  const burst = currentInput.length
    ? currentInput.length * 12000 / Math.max(350, burstElapsed)
    : engineRef.current.lastBurst
  const showFocusWarning = !focused && preferences.outOfFocusWarning
  const smoothCaretMs = { off: 0, fast: 45, medium: 85, slow: 145 }[preferences.smoothCaret]

  return (
    <section
      ref={stageRef}
      className="monkey-page"
      aria-label="Type typing test"
      data-phase={phase}
      onBlur={event => {
        const nextFocus = event.relatedTarget as Node | null
        if (!nextFocus || !stageRef.current?.contains(nextFocus)) {
          setFocused(false)
        }
      }}
    >
      <div className={`monkey-toolbar-wrap${focusFaded ? ' is-faded' : ''}`}>
        <div className="monkey-toolbar" role="toolbar" aria-label="Typing test options">
          {(mode === 'time' || mode === 'words') && (
            <>
              <div className="monkey-pill-group">
                <button
                  type="button"
                  className="monkey-pill"
                  aria-pressed={punctuation}
                  onClick={e => {
                    patchPreferences({punctuation: !punctuation})
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  @ punctuation
                </button>
                <button
                  type="button"
                  className="monkey-pill"
                  aria-pressed={numbers}
                  onClick={e => {
                    patchPreferences({numbers: !numbers})
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  # numbers
                </button>
              </div>
              <span className="monkey-divider" aria-hidden="true" />
            </>
          )}

          <GlassTabs
            key={theme}
            size="sm"
            options={MODE_OPTIONS}
            value={mode}
            aria-label="Typing mode"
            highlightClassName="glass-lens-color"
            onValueChange={nextMode => patchPreferences({mode: nextMode as MonkeyMode})}
          />

          <span className="monkey-divider" aria-hidden="true" />

          <div className="monkey-pill-group">
            {mode === 'time' && (
              <>
                {TIME_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    className="monkey-pill"
                    aria-pressed={durationSeconds === preset}
                    onClick={e => {
                      patchPreferences({duration: preset})
                      if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                    }}
                  >
                    {preset}
                  </button>
                ))}
                {isCustomTimePreset && (
                  <button
                    type="button"
                    className="monkey-pill"
                    aria-pressed="true"
                    onClick={() => setDurationModalOpen(true)}
                  >
                    {durationSeconds === 0 ? '∞' : durationSeconds}
                  </button>
                )}
                <button
                  type="button"
                  className="monkey-pill monkey-icon-pill"
                  aria-label="Custom test duration"
                  title="Custom test duration"
                  onClick={() => setDurationModalOpen(true)}
                >
                  <ToolsIcon />
                </button>
              </>
            )}

            {mode === 'words' && (
              <>
                {WORD_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    className="monkey-pill"
                    aria-pressed={wordCount === preset}
                    onClick={e => {
                      patchPreferences({wordCount: preset})
                      if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                    }}
                  >
                    {preset}
                  </button>
                ))}
                {isCustomWordPreset && (
                  <button
                    type="button"
                    className="monkey-pill"
                    aria-pressed="true"
                    onClick={() => setWordsModalOpen(true)}
                  >
                    {wordCount}
                  </button>
                )}
                <button
                  type="button"
                  className="monkey-pill monkey-icon-pill"
                  aria-label="Custom word amount"
                  title="Custom word amount"
                  onClick={() => setWordsModalOpen(true)}
                >
                  <ToolsIcon />
                </button>
              </>
            )}

            {mode === 'quote' &&
              QUOTE_GROUPS.map(group => (
                <button
                  key={group}
                  type="button"
                  className="monkey-pill"
                  aria-pressed={quoteGroup === group}
                  onClick={e => {
                    patchPreferences({quoteGroup: group})
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  {group}
                </button>
              ))}

            {mode === 'zen' && (
              <button
                type="button"
                className="monkey-pill monkey-zen-hint"
                onClick={() => {
                  if (engineRef.current.phase === 'typing') completeTest(undefined, true)
                }}
              >
                Shift + Enter to finish zen
              </button>
            )}

            {mode === 'custom' && (
              <button
                type="button"
                className="monkey-pill"
                onClick={() => setCustomModalOpen(true)}
              >
                change
              </button>
            )}
          </div>
        </div>
      </div>

      {phase !== 'done' ? (
        <div className="monkey-stage">
          <div className="monkey-subbar">
            <div className="monkey-counter-slot">
              {preferences.liveProgress && <span className={`monkey-live-counter${phase === 'typing' ? ' is-visible' : ''}`} aria-live="off">
                {liveCounter || '0'}
              </span>}
              {live && <div className="monkey-live-metrics" aria-live="off">
                {preferences.liveWpm && <span>{formatMetric(live.wpm)} WPM</span>}
                {preferences.liveAccuracy && <span>{formatMetric(live.accuracy)}%</span>}
                {preferences.liveBurst && <span>{formatMetric(burst)} burst</span>}
              </div>}
            </div>

            <button
              type="button"
              className="monkey-lang-trigger"
              aria-label={`Select word list: ${languageMeta.label}`}
              onClick={() => setLangModalOpen(true)}
            >
              <GlobeIcon />
              <span>{mode === 'quote' ? 'english quotes' : mode === 'custom' ? 'custom text' : languageMeta.label}</span>
            </button>

            <div className="monkey-subbar-right">
              <button
                type="button"
                className="monkey-pill monkey-keyboard-toggle"
                aria-pressed={showKeyboard}
                onClick={e => {
                  patchPreferences({keymapMode: showKeyboard ? 'off' : 'next'})
                  if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                }}
              >
                <KeyboardIcon />
                <span>Keyboard {showKeyboard ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          {readAhead && (
            <div className="monkey-readahead-bar" role="region" aria-label="Read Ahead status">
              <span className="monkey-readahead-badge font-mono-tabular">
                READ AHEAD · Lead: {readAheadLead}
              </span>
              <div className="monkey-readahead-actions">
                <button
                  type="button"
                  className="monkey-pill"
                  aria-label="Decrease read ahead lead"
                  disabled={readAheadLead <= 1}
                  onClick={e => {
                    patchPreferences({ readAheadLead: Math.max(1, readAheadLead - 1) })
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  −
                </button>
                <button
                  type="button"
                  className="monkey-pill"
                  aria-label="Increase read ahead lead"
                  disabled={readAheadLead >= 5}
                  onClick={e => {
                    patchPreferences({ readAheadLead: Math.min(5, readAheadLead + 1) })
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  +
                </button>
                <button
                  type="button"
                  className="monkey-pill"
                  onClick={e => {
                    patchPreferences({ readAhead: false })
                    if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                  }}
                >
                  Off
                </button>
              </div>
            </div>
          )}

          {loadError ? (
            <div className="monkey-error-box" role="alert">
              <p>{loadError}</p>
              <button type="button" className="btn btn--primary" onClick={() => void buildFreshTest()}>
                Retry
              </button>
            </div>
          ) : (
            <div
              ref={viewportRef}
              className={`monkey-viewport-wrap${showFocusWarning ? ' is-unfocused' : ''}${loading ? ' is-loading' : ''}`}
              tabIndex={0}
              role="region"
              aria-label={`Word stream. Start typing to begin.${restart ? ` Press ${restart} to restart.` : ''}`}
              data-tape={effectiveTape}
              data-read-ahead={readAheadActive || undefined}
              data-all-lines={showAllLines && effectiveTape === 'off'}
              data-highlight={preferences.highlightMode}
              data-caret={preferences.caretStyle}
              aria-busy={loading}
              style={{
                '--monkey-word-size': `${fontSize}px`,
                '--monkey-line-height': `${Math.round(fontSize * 1.65)}px`,
                '--monkey-line-width': preferences.maxLineWidth ? `${preferences.maxLineWidth}%` : '100%',
                '--monkey-caret-speed': `${smoothCaretMs}ms`,
                '--monkey-line-speed': preferences.smoothLineScroll ? '150ms' : '0ms',
              } as CSSProperties}
              onClick={() => viewportRef.current?.focus({preventScroll: true})}
              onFocus={() => setFocused(true)}
              onPaste={e => e.preventDefault()}
              onDrop={e => e.preventDefault()}
              onBeforeInput={e => {
                if (isBulkInputInjection(e.nativeEvent as InputEvent)) e.preventDefault()
              }}
            >
              {loading && <p role="status" className="monkey-loading">Loading word list…</p>}
              {capsLock && preferences.capsLockWarning && <p role="status" className="monkey-caps-warning">Caps Lock is on</p>}
              <div className="monkey-words-viewport">
                <div
                  ref={wordsContainerRef}
                  className={`monkey-words-inner${phase === 'idle' && wordIndex === 0 && currentInput.length === 0 ? ' is-instant' : ''}`}
                  style={{ transform: effectiveTape === 'off' ? `translate3d(0, ${scrollOffset}px, 0)` : `translate3d(${scrollOffset}px, 0, 0)` }}
                >
                  {!readAheadMaskActive && (
                    <i
                      className={`monkey-caret${phase === 'typing' ? ' is-active' : ''}${wordIndex === 0 && currentInput.length === 0 ? ' is-instant' : ''}`}
                      style={{
                        transform: `translate3d(${caretPos.x}px, ${caretPos.y}px, 0)`,
                        height: `${caretPos.height}px`,
                        '--caret-glyph-width': `${caretPos.width}px`,
                      } as CSSProperties}
                      aria-hidden="true"
                    />
                  )}
                  {readAheadMaskActive && maskRect && (
                    <div
                      className="monkey-read-ahead-mask"
                      aria-hidden="true"
                      style={{ left: `${maskRect.left}px`, width: `${maskRect.width}px` }}
                    />
                  )}
                  {pacePos && <i className="monkey-pace-caret" aria-hidden="true"
                    style={{ transform: `translate3d(${pacePos.x}px, ${pacePos.y}px, 0)`, height: pacePos.height }} />}

                  {words.map((targetWord, wIdx) => {
                    const isCurrent = wIdx === wordIndex
                    const isPast = wIdx < wordIndex
                    const typed = isCurrent ? currentInput : isPast ? (wordInputs[wIdx] ?? '') : ''
                    const hasWordError = !preferences.blindMode && isPast && typed !== targetWord

                    if (mode === 'zen') {
                      const letters = typed.split('')
                      return (
                        <span key={wIdx} data-word={wIdx} data-active={isCurrent} className="monkey-word">
                          {letters.length === 0 && wIdx === 0 ? (
                            <span className="monkey-zen-placeholder">Start typing freely...</span>
                          ) : (
                            letters.map((ch, cIdx) => (
                              <span key={cIdx} data-char={cIdx} className="monkey-char is-correct">
                                {ch}
                              </span>
                            ))
                          )}
                        </span>
                      )
                    }

                    const extra = preferences.hideExtraLetters || preferences.blindMode ? '' : typed.slice(targetWord.length)
                    const rejected = isCurrent && !preferences.blindMode ? blockedChar : ''
                    const readAheadZone = readAheadActive
                      ? wIdx < wordIndex
                        ? 'past'
                        : readAheadMaskActive && wIdx < wordIndex + readAheadLead
                          ? 'masked'
                          : wIdx === wordIndex
                            ? 'active'
                            : 'ahead'
                      : undefined
                    return (
                      <span
                        key={wIdx}
                        data-word={wIdx}
                        data-active={isCurrent}
                        data-next={wIdx === wordIndex + 1}
                        data-zone={readAheadZone}
                        className={`monkey-word${hasWordError ? ' has-error' : ''}`}
                      >
                        {targetWord.split('').map((expectedChar, cIdx) => {
                          const wrong = cIdx < typed.length && typed[cIdx] !== expectedChar && !preferences.blindMode
                          const pending = rejected !== '' && cIdx === typed.length
                          const stateClass = wrong || pending ? 'is-incorrect' : cIdx < typed.length ? 'is-correct' : 'is-untyped'
                          const observed = pending ? rejected : wrong ? typed[cIdx] : ''
                          const visible = observed === ' ' ? '␣' : observed
                          return (
                            <span key={cIdx} data-char={cIdx} className={`monkey-char ${stateClass}`}
                              data-typo={observed && preferences.indicateTypos === 'below' ? visible : undefined}>
                              {observed && preferences.indicateTypos === 'replace' ? visible : expectedChar}
                            </span>
                          )
                        })}
                        {extra.split('').map((extraChar, eIdx) => (
                          <span
                            key={`e-${eIdx}`}
                            data-char={targetWord.length + eIdx}
                            className="monkey-char is-extra"
                          >
                            {extraChar}
                          </span>
                        ))}
                        {rejected && !preferences.hideExtraLetters && typed.length >= targetWord.length && <span className="monkey-blocked" aria-hidden="true">
                          {rejected === ' ' ? '␣' : rejected}
                        </span>}
                      </span>
                    )
                  })}
                </div>
              </div>

              {showFocusWarning && (
                <div className="monkey-focus-overlay">
                  <span>Click here or press any key to focus</span>
                </div>
              )}
            </div>
          )}

          {showKeyboard && <MonkeyKeyboard
            nextChar={preferences.keymapMode === 'next' ? nextExpectedChar : ''}
            pressedKey={['react', 'next'].includes(preferences.keymapMode) ? pressedKey : null}
            size={preferences.keyboardSize} legend={preferences.keymapLegend} />}

          <div className="monkey-bottom-bar">
            <button
              type="button"
              className={`monkey-restart-btn${tabPrimed ? ' is-primed' : ''}`}
              aria-label={restart ? `Restart test (${restart})` : 'Restart test'}
              onClick={() => {
                void buildFreshTest()
                viewportRef.current?.focus({ preventScroll: true })
              }}
            >
              <RestartIcon />
              <span>
                {restart ? <><kbd>{restart}</kbd> to restart</> : 'Restart'}
              </span>
            </button>
            <button type="button" className="monkey-restart-btn" aria-label="Typing settings" aria-haspopup="dialog"
              onClick={() => setSettingsOpen(true)}>
              <ToolsIcon />
            </button>
            <button type="button" className="monkey-restart-btn monkey-palette-trigger" aria-label="Command palette"
              onClick={() => setPaletteOpen(true)}><kbd>{paletteShortcut}</kbd> Commands</button>
          </div>
        </div>
      ) : (
        completedResult && (
          <MonkeyResults
            result={completedResult}
            decimals={preferences.decimalPlaces}
            onNextTest={() => void buildFreshTest()}
            onRepeatTest={handleRepeatTest}
          />
        )
      )}

      <TypingSettings open={settingsOpen} setOpen={next => {
        setSettingsOpen(next)
        if (!next) setFocused(true)
      }} value={preferences} onChange={setPreferences} focusAfter={focusAfterDialog} />

      <TypeCommandPalette open={paletteOpen} setOpen={next => {
        setPaletteOpen(next)
        if (!next) setFocused(true)
      }} value={preferences} onChange={setPreferences} focusAfter={focusAfterDialog}
        restartTest={() => void buildFreshTest()} openSettings={() => setSettingsOpen(true)}
        editText={() => setCustomModalOpen(true)} />

      <LanguagePickerDialog
        open={langModalOpen}
        onOpenChange={setLangModalOpen}
        selectedId={languageId}
        onSelect={nextId => {
          patchPreferences({language: nextId, mode: mode === 'time' ? 'time' : 'words'})
          setFocused(true)
        }}
      />

      <NumberPromptDialog
        open={durationModalOpen}
        onOpenChange={setDurationModalOpen}
        title="Test Duration"
        help="Enter any duration in seconds, or 0 for infinite stopwatch mode."
        initialValue={durationSeconds}
        min={0}
        max={3600}
        onApply={val => {
          patchPreferences({duration: val, mode: 'time'})
          setFocused(true)
        }}
      />

      <NumberPromptDialog
        open={wordsModalOpen}
        onOpenChange={setWordsModalOpen}
        title="Custom Word Amount"
        help="Enter the number of words to generate for this test (1 to 1000)."
        initialValue={wordCount}
        min={1}
        max={1000}
        onApply={val => {
          patchPreferences({wordCount: val, mode: 'words'})
          setFocused(true)
        }}
      />

      <CustomTextDialog
        open={customModalOpen}
        onOpenChange={setCustomModalOpen}
        initialText={customText}
        onApply={nextText => {
          patchPreferences({customText: nextText, mode: 'custom'})
          setFocused(true)
        }}
      />
    </section>
  )
}
