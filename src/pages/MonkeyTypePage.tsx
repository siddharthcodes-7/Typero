import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { GlassTabs } from '@/components/liquid-glass'
import { useTyperoTheme } from '@/context/ThemeContext'
import {
  CustomTextDialog,
  LanguagePickerDialog,
  NumberPromptDialog,
} from '@/components/monkey/MonkeyDialogs'
import { MonkeyKeyboard, normalizeKeyId } from '@/components/monkey/MonkeyKeyboard'
import { readTypingPreferences, restartChord, saveTypingPreferences, TypingSettings } from '@/components/monkey/TypingSettings'
import {
  MonkeyResults,
  type MonkeyCompletedResult,
  type MonkeySamplePoint,
} from '@/components/monkey/MonkeyResults'
import {
  DEFAULT_CUSTOM_TEXT,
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
import type { TyperoTelemetryRun } from '@/lib/runtime'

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
const LINE_HEIGHT_PX = 50
const CARET_OFFSET_Y = 7
const CARET_DEFAULT_HEIGHT = 36
const SHOW_KEYBOARD_KEY = 'typero.monkey.showKeyboard'
const LANGUAGE_STORAGE_KEY = 'typero.monkey.language'

type RunPhase = 'idle' | 'typing' | 'done'

interface EngineState {
  phase: RunPhase
  startedAt: number
  keystrokes: number
  errorKeystrokes: number
  telemetry: TyperoTelemetryRun | null
  wordInputs: string[]
  wordIndex: number
  currentInput: string
  points: MonkeySamplePoint[]
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw) === true
  } catch {
    return fallback
  }
}

function readStoredString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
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
  const wpm = Math.max(0, Math.round(correct / 5 / minutes))
  const rawWpm = Math.max(0, Math.round(rawChars / 5 / minutes))
  const accuracy =
    state.keystrokes > 0
      ? Math.max(0, Math.min(100, Math.round(((state.keystrokes - state.errorKeystrokes) / state.keystrokes) * 100)))
      : 100

  return { wpm, rawWpm, accuracy, chars: { correct, incorrect, extra, missed } }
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
  const [mode, setMode] = useState<MonkeyMode>('time')
  const [durationSeconds, setDurationSeconds] = useState<number>(30)
  const [wordCount, setWordCount] = useState<number>(50)
  const [quoteGroup, setQuoteGroup] = useState<QuoteLengthGroup>('medium')
  const [punctuation, setPunctuation] = useState<boolean>(false)
  const [numbers, setNumbers] = useState<boolean>(false)
  const [languageId, setLanguageId] = useState<string>(() => readStoredString(LANGUAGE_STORAGE_KEY, 'english'))
  const [customText, setCustomText] = useState<string>(DEFAULT_CUSTOM_TEXT)
  const [showKeyboard, setShowKeyboard] = useState<boolean>(() => readStoredBoolean(SHOW_KEYBOARD_KEY, true))

  const [words, setWords] = useState<string[]>([])
  const [activeQuote, setActiveQuote] = useState<MonkeyQuote | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string>('')

  const [phase, setPhase] = useState<RunPhase>('idle')
  const [wordIndex, setWordIndex] = useState<number>(0)
  const [currentInput, setCurrentInput] = useState<string>('')
  const [wordInputs, setWordInputs] = useState<string[]>([])
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0)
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
  const [preferences, setPreferences] = useState(readTypingPreferences)

  const [scrollOffset, setScrollOffset] = useState<number>(0)
  const [caretPos, setCaretPos] = useState<{ x: number; y: number; height: number }>({
    x: 0,
    y: CARET_OFFSET_Y,
    height: CARET_DEFAULT_HEIGHT,
  })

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

  const engineRef = useRef<EngineState>({
    phase: 'idle',
    startedAt: 0,
    keystrokes: 0,
    errorKeystrokes: 0,
    telemetry: null,
    wordInputs: [],
    wordIndex: 0,
    currentInput: '',
    points: [],
  })

  const dialogOpen = langModalOpen || durationModalOpen || wordsModalOpen || customModalOpen || settingsOpen
  const restartShortcut = preferences.shortcut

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
    setWords(nextWords)
    setActiveQuote(quote)
    lastSecondRecordedRef.current = -1
    secondErrorsRef.current = 0
    engineRef.current = {
      phase: 'idle',
      startedAt: 0,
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
    setCompletedResult(null)
    setFocusFaded(false)
    setTabPrimed(false)
    setScrollOffset(0)
    setCaretPos({ x: 0, y: CARET_OFFSET_Y, height: CARET_DEFAULT_HEIGHT })
    setFocused(true)
  }, [])

  const buildFreshTest = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      if (mode === 'zen') {
        resetEngine([''], null)
        return
      }
      if (mode === 'custom') {
        resetEngine(parseCustomWords(customText), null)
        return
      }
      if (mode === 'quote') {
        const data = await loadEnglishQuotes()
        const picked = pickQuote(data, quoteGroup, lastQuoteIdRef.current)
        lastQuoteIdRef.current = picked.id
        resetEngine(picked.text.trim().split(/\s+/), picked)
        return
      }

      const file = await loadLanguageWords(languageId)
      wordPoolRef.current = file.words
      const targetCount = mode === 'words' ? wordCount : 80
      const generated = generateWords({
        pool: file.words,
        count: targetCount,
        punctuation,
        numbers,
        isFiniteSentence: mode === 'words',
      })
      resetEngine(generated, null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Monkeytype word data.')
    } finally {
      setLoading(false)
    }
  }, [mode, wordCount, quoteGroup, languageId, punctuation, numbers, customText, resetEngine])

  useEffect(() => {
    void buildFreshTest()
  }, [buildFreshTest])

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_KEYBOARD_KEY, JSON.stringify(showKeyboard))
    } catch {}
  }, [showKeyboard])

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, languageId)
    } catch {}
  }, [languageId])

  const completeTest = useCallback(
    (overrideElapsedMs?: number, includeFinalWord = true) => {
      const eng = engineRef.current
      if (eng.phase === 'done') return
      const nowMs = performance.now()
      const elapsedMs = overrideElapsedMs ?? Math.max(350, nowMs - eng.startedAt)
      eng.phase = 'done'

      const stats = computeStats(eng, wordsRef.current, mode, elapsedMs, includeFinalWord)
      const finalSec = Math.max(1, Math.round(elapsedMs / 1000))
      const lastPoint = eng.points[eng.points.length - 1]
      const points: MonkeySamplePoint[] =
        !lastPoint || lastPoint.second < finalSec
          ? [...eng.points, { second: finalSec, net: stats.wpm, raw: stats.rawWpm, errors: secondErrorsRef.current }]
          : eng.points

      if (eng.telemetry) {
        window.TyperoAnalytics.sample(eng.telemetry, finalSec, stats.wpm, stats.rawWpm)
      }

      const consistency = window.TyperoAnalytics?.consistency
        ? window.TyperoAnalytics.consistency(points)
        : 100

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

      const id = `monkey-${Date.now().toString(36)}`
      const recorded = window.TyperoProgress.record({
        id,
        wpm: stats.wpm,
        accuracy: stats.accuracy,
        ms: Math.round(elapsedMs),
        mode: testType,
      })
      if (eng.telemetry) {
        window.TyperoAnalytics.finish(eng.telemetry, recorded)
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
      })
    },
    [mode, durationSeconds, wordCount, quoteGroup, punctuation, numbers, languageMeta.label, activeQuote],
  )

  useEffect(() => {
    if (phase !== 'typing') return
    const timer = window.setInterval(() => {
      const eng = engineRef.current
      if (eng.phase !== 'typing') return
      const elapsedMs = performance.now() - eng.startedAt
      const sec = Math.floor(elapsedMs / 1000)
      setElapsedSeconds(sec)

      if (sec > lastSecondRecordedRef.current) {
        lastSecondRecordedRef.current = sec
        const stats = computeStats(eng, wordsRef.current, mode, Math.max(500, elapsedMs))
        const point: MonkeySamplePoint = {
          second: sec,
          net: stats.wpm,
          raw: stats.rawWpm,
          errors: secondErrorsRef.current,
        }
        eng.points.push(point)
        if (eng.telemetry) {
          window.TyperoAnalytics.sample(eng.telemetry, sec, stats.wpm, stats.rawWpm)
        }
        secondErrorsRef.current = 0
      }

      if (mode === 'time' && durationSeconds > 0 && elapsedMs >= durationSeconds * 1000) {
        window.clearInterval(timer)
        completeTest(durationSeconds * 1000, false)
      }
    }, 100)

    return () => window.clearInterval(timer)
  }, [phase, mode, durationSeconds, completeTest])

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
      const merged = [...wordsRef.current, ...extra]
      wordsRef.current = merged
      setWords(merged)
    },
    [mode, punctuation, numbers],
  )

  const syncEngineToReact = useCallback((eng: EngineState) => {
    setWordIndex(eng.wordIndex)
    setCurrentInput(eng.currentInput)
    setWordInputs([...eng.wordInputs])
  }, [])

  const applyPrintableKey = useCallback(
    (char: string) => {
      const eng = engineRef.current
      if (eng.phase === 'done' || loading || loadError) return

      if (eng.phase === 'idle') {
        eng.phase = 'typing'
        eng.startedAt = performance.now()
        eng.telemetry = window.TyperoAnalytics ? window.TyperoAnalytics.session() : null
        eng.points = []
        lastSecondRecordedRef.current = 0
        setPhase('typing')
      }

      setFocused(true)
      setFocusFaded(true)
      setTabPrimed(false)

      const now = performance.now() - eng.startedAt
      if (char === ' ') {
        if (eng.currentInput.length === 0) return

        const currentTarget = wordsRef.current[eng.wordIndex] ?? ''
        const spaceCorrect = mode === 'zen' || eng.currentInput === currentTarget
        eng.keystrokes += 1
        if (!spaceCorrect) {
          eng.errorKeystrokes += 1
          secondErrorsRef.current += 1
        }
        if (eng.telemetry) {
          window.TyperoAnalytics.press(eng.telemetry, ' ', spaceCorrect, now)
        }

        eng.wordInputs[eng.wordIndex] = eng.currentInput
        eng.wordIndex += 1
        eng.currentInput = ''

        if (mode === 'zen') {
          const grown = [...wordsRef.current, '']
          wordsRef.current = grown
          setWords(grown)
        } else if (eng.wordIndex >= wordsRef.current.length) {
          syncEngineToReact(eng)
          completeTest(undefined, true)
          return
        } else {
          appendTimeWordsIfNeeded(eng.wordIndex)
        }

        syncEngineToReact(eng)
        return
      }

      const targetWord = wordsRef.current[eng.wordIndex] ?? ''
      if (mode !== 'zen' && eng.currentInput.length >= targetWord.length + 12) return

      const pos = eng.currentInput.length
      const expectedChar = mode === 'zen' ? char : (targetWord[pos] ?? '')
      const isCorrect = mode === 'zen' || (expectedChar.length > 0 && char === expectedChar)

      eng.keystrokes += 1
      if (!isCorrect) {
        eng.errorKeystrokes += 1
        secondErrorsRef.current += 1
      }
      if (eng.telemetry) {
        const bigram = pos > 0 && expectedChar ? `${targetWord[pos - 1] ?? ''}${expectedChar}` : undefined
        window.TyperoAnalytics.press(eng.telemetry, expectedChar || char, isCorrect, now, bigram)
      }

      window.TyperoKeySound?.(isCorrect)

      const nextInput = eng.currentInput + char
      eng.currentInput = nextInput
      if (mode === 'zen') {
        const updatedWords = [...wordsRef.current]
        updatedWords[eng.wordIndex] = nextInput
        wordsRef.current = updatedWords
        setWords(updatedWords)
      }

      syncEngineToReact(eng)

      if (
        (mode === 'words' || mode === 'quote' || mode === 'custom') &&
        eng.wordIndex === wordsRef.current.length - 1 &&
        nextInput === targetWord
      ) {
        completeTest(undefined, true)
      }
    },
    [loading, loadError, mode, syncEngineToReact, appendTimeWordsIfNeeded, completeTest],
  )

  const applyBackspace = useCallback(
    (wordErase: boolean) => {
      const eng = engineRef.current
      if (eng.phase === 'done' || loading) return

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

      if (eng.wordIndex > 0) {
        const prevIdx = eng.wordIndex - 1
        const prevTyped = eng.wordInputs[prevIdx] ?? ''
        const prevTarget = wordsRef.current[prevIdx] ?? ''
        if (mode === 'zen' || prevTyped !== prevTarget) {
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
    [loading, mode, syncEngineToReact],
  )

  const handleRepeatTest = useCallback(() => {
    resetEngine([...wordsRef.current], activeQuote)
  }, [resetEngine, activeQuote])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (dialogOpen || event.defaultPrevented || event.isComposing) return
      const activeEl = document.activeElement as HTMLElement | null
      const targetEl = event.target as HTMLElement | null
      const isEditable = (el: HTMLElement | null) =>
        Boolean(el && (el.matches('input, textarea, select') || el.isContentEditable))
      if (isEditable(activeEl) || isEditable(targetEl)) {
        return
      }

      const norm = normalizeKeyId(event.key)
      setPressedKey(norm.id === 'shift' && event.code === 'ShiftRight' ? 'shiftright' : norm.id)
      if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current)
      keyFlashTimerRef.current = window.setTimeout(() => setPressedKey(null), 140)

      const inTypingSurface = activeEl === document.body || Boolean(activeEl && viewportRef.current?.contains(activeEl))
      const chord = restartChord(event)
      const usesSequence = restartShortcut === 'Tab + Enter'
      const completesSequence = usesSequence && tabPrimed && event.key === 'Enter' &&
        !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat
      const resultTab = usesSequence && chord === 'Tab' && engineRef.current.phase === 'done' && activeEl === document.body

      if ((inTypingSurface && (completesSequence || chord === restartShortcut)) || resultTab) {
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
        applyBackspace(event.ctrlKey || event.metaKey || event.altKey)
        return
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        applyPrintableKey(event.key)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialogOpen, restartShortcut, tabPrimed, mode, durationSeconds, buildFreshTest, clearRunTimers, completeTest, applyBackspace, applyPrintableKey])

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
    const wordEl = container.querySelector<HTMLElement>(`[data-word="${wordIndex}"]`)
    if (!wordEl) return

    const lineHeight = parseFloat(getComputedStyle(container).lineHeight) || LINE_HEIGHT_PX
    const row = Math.round(wordEl.offsetTop / lineHeight)
    const nextScroll = Math.max(0, (row - 1) * lineHeight)
    setScrollOffset(prev => (prev === nextScroll ? prev : nextScroll))

    const containerRect = container.getBoundingClientRect()
    const targetWord = wordsRef.current[wordIndex] ?? ''
    const typedLen = currentInput.length
    const charEls = wordEl.querySelectorAll<HTMLElement>('[data-char]')

    let x = 0
    let y = 0
    let height = CARET_DEFAULT_HEIGHT

    if (charEls.length === 0) {
      const wordRect = wordEl.getBoundingClientRect()
      x = wordRect.left - containerRect.left
      height = Math.min(wordRect.height, preferences.fontSize * 1.2)
      y = wordRect.top - containerRect.top + (wordRect.height - height) / 2
    } else if (typedLen < targetWord.length && charEls[typedLen]) {
      const charRect = charEls[typedLen].getBoundingClientRect()
      x = charRect.left - containerRect.left
      y = charRect.top - containerRect.top
      height = charRect.height
    } else {
      const lastCharRect = charEls[charEls.length - 1].getBoundingClientRect()
      x = lastCharRect.right - containerRect.left
      y = lastCharRect.top - containerRect.top
      height = lastCharRect.height
    }

    setCaretPos({ x, y, height })
  }, [wordIndex, currentInput, phase, preferences.fontSize])

  useLayoutEffect(() => {
    measureCaretAndScroll()
  }, [measureCaretAndScroll, words, scrollOffset])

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

  const nextExpectedChar = useMemo(() => {
    if (phase === 'done' || mode === 'zen') return ''
    const target = words[wordIndex] ?? ''
    if (currentInput.length < target.length) return target[currentInput.length]
    return wordIndex < words.length - 1 ? ' ' : ''
  }, [phase, mode, words, wordIndex, currentInput])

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
                    setPunctuation(v => !v)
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
                    setNumbers(v => !v)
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
            onValueChange={nextMode => setMode(nextMode as MonkeyMode)}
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
                      setDurationSeconds(preset)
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
                      setWordCount(preset)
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
                    setQuoteGroup(group)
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
              <span className={`monkey-live-counter${phase === 'typing' ? ' is-visible' : ''}`} aria-live="off">
                {liveCounter || '0'}
              </span>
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
                  setShowKeyboard(v => !v)
                  if (e.detail > 0) viewportRef.current?.focus({ preventScroll: true })
                }}
              >
                <KeyboardIcon />
                <span>Keyboard {showKeyboard ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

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
              className={`monkey-viewport-wrap${!focused ? ' is-unfocused' : ''}${loading ? ' is-loading' : ''}`}
              tabIndex={0}
              role="region"
              aria-label={`Word stream. Start typing to begin. Press ${restartShortcut} to restart.`}
              style={{ '--monkey-word-size': `${preferences.fontSize}px`, '--monkey-line-height': `${Math.round(preferences.fontSize * 5 / 3)}px` } as CSSProperties}
              onClick={() => setFocused(true)}
              onFocus={() => setFocused(true)}
            >
              <div className="monkey-words-viewport">
                <div
                  ref={wordsContainerRef}
                  className="monkey-words-inner"
                  style={{ transform: `translate3d(0, -${scrollOffset}px, 0)` }}
                >
                  <i
                    className={`monkey-caret${phase === 'typing' ? ' is-active' : ''}${wordIndex === 0 && currentInput.length === 0 ? ' is-instant' : ''}`}
                    style={{
                      transform: `translate3d(${caretPos.x}px, ${caretPos.y}px, 0)`,
                      height: `${caretPos.height}px`,
                    }}
                    aria-hidden="true"
                  />

                  {words.map((targetWord, wIdx) => {
                    const isCurrent = wIdx === wordIndex
                    const isPast = wIdx < wordIndex
                    const typed = isCurrent ? currentInput : isPast ? (wordInputs[wIdx] ?? '') : ''
                    const hasWordError = isPast && typed !== targetWord

                    if (mode === 'zen') {
                      const letters = typed.split('')
                      return (
                        <span key={wIdx} data-word={wIdx} className="monkey-word">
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

                    const extra = typed.length > targetWord.length ? typed.slice(targetWord.length) : ''
                    return (
                      <span
                        key={wIdx}
                        data-word={wIdx}
                        className={`monkey-word${hasWordError ? ' has-error' : ''}`}
                      >
                        {targetWord.split('').map((expectedChar, cIdx) => {
                          let stateClass = 'is-untyped'
                          if (cIdx < typed.length) {
                            stateClass = typed[cIdx] === expectedChar ? 'is-correct' : 'is-incorrect'
                          }
                          return (
                            <span key={cIdx} data-char={cIdx} className={`monkey-char ${stateClass}`}>
                              {expectedChar}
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
                      </span>
                    )
                  })}
                </div>
              </div>

              {!focused && (
                <div className="monkey-focus-overlay">
                  <span>Click here or press any key to focus</span>
                </div>
              )}
            </div>
          )}

          {showKeyboard && <MonkeyKeyboard nextChar={nextExpectedChar} pressedKey={pressedKey} size={preferences.keyboardSize} />}

          <div className="monkey-bottom-bar">
            <button
              type="button"
              className={`monkey-restart-btn${tabPrimed ? ' is-primed' : ''}`}
              aria-label={`Restart test (${restartShortcut})`}
              onClick={() => {
                void buildFreshTest()
                viewportRef.current?.focus({ preventScroll: true })
              }}
            >
              <RestartIcon />
              <span>
                <kbd>{restartShortcut}</kbd> to restart
              </span>
            </button>
            <button type="button" className="monkey-restart-btn" aria-label="Typing settings" aria-haspopup="dialog"
              onClick={() => setSettingsOpen(true)}>
              <ToolsIcon />
            </button>
          </div>
        </div>
      ) : (
        completedResult && (
          <MonkeyResults
            result={completedResult}
            onNextTest={() => void buildFreshTest()}
            onRepeatTest={handleRepeatTest}
          />
        )
      )}

      <TypingSettings open={settingsOpen} setOpen={next => {
        setSettingsOpen(next)
        if (!next) setFocused(true)
      }} value={preferences} onChange={setPreferences} />

      <LanguagePickerDialog
        open={langModalOpen}
        onOpenChange={setLangModalOpen}
        selectedId={languageId}
        onSelect={nextId => {
          setLanguageId(nextId)
          if (mode === 'quote' || mode === 'custom' || mode === 'zen') setMode('words')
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
          setDurationSeconds(val)
          setMode('time')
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
          setWordCount(val)
          setMode('words')
          setFocused(true)
        }}
      />

      <CustomTextDialog
        open={customModalOpen}
        onOpenChange={setCustomModalOpen}
        initialText={customText}
        onApply={nextText => {
          setCustomText(nextText)
          setMode('custom')
          setFocused(true)
        }}
      />
    </section>
  )
}
