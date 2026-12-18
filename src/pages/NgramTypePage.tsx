import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { useTyperoTheme } from '@/context/ThemeContext'
import {
  BIGRAMS,
  DEFAULT_CUSTOM_NGRAMS,
  NGRAM_WORDS,
  TETRAGRAMS,
  TRIGRAMS,
  generateNgramLessons,
  type NgramScope,
  type NgramSource,
} from '@/data/ngrams'
import { AntiCheatSession, BOT_SAVE_FAILED_MESSAGE, clampCustomInputText, isBulkInputInjection, isTrustedInputEvent } from '@/lib/antiCheat'
import { hrefs } from '@/lib/runtime'
import { playTypeSound, unlockTypeAudio } from '@/lib/typeAudio'

interface NgramSettings {
  source: NgramSource
  scope: NgramScope
  combination: number
  repetition: number
  minWpm: number
  minAccuracy: number
  soundEnabled: boolean
  customText: string
}

const STORAGE_KEY = 'typero.ngram.v1'

const DEFAULT_SETTINGS: NgramSettings = {
  source: 'bigrams',
  scope: 50,
  combination: 2,
  repetition: 3,
  minWpm: 40,
  minAccuracy: 100,
  soundEnabled: true,
  customText: DEFAULT_CUSTOM_NGRAMS.join(' '),
}

const SOURCE_OPTIONS: { value: NgramSource; label: string }[] = [
  { value: 'bigrams', label: 'Bigrams' },
  { value: 'trigrams', label: 'Trigrams' },
  { value: 'tetragrams', label: 'Tetragrams' },
  { value: 'words', label: 'Words' },
  { value: 'custom', label: 'Custom' },
]

const SCOPE_OPTIONS: { value: string; label: string }[] = [
  { value: '50', label: 'Top 50' },
  { value: '100', label: 'Top 100' },
  { value: '150', label: 'Top 150' },
  { value: '200', label: 'Top 200' },
]

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

function readNgramSettings(): NgramSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return DEFAULT_SETTINGS
    const validSource = SOURCE_OPTIONS.some(o => o.value === saved.source) ? (saved.source as NgramSource) : 'bigrams'
    const validScope = [50, 100, 150, 200].includes(saved.scope) ? (saved.scope as NgramScope) : 50
    return {
      source: validSource,
      scope: validScope,
      combination: clampInt(saved.combination, 1, 10, 2),
      repetition: clampInt(saved.repetition, 1, 10, 3),
      minWpm: clampInt(saved.minWpm, 1, 300, 40),
      minAccuracy: clampInt(saved.minAccuracy, 1, 100, 100),
      soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true,
      customText: typeof saved.customText === 'string' && saved.customText.trim()
        ? saved.customText
        : DEFAULT_CUSTOM_NGRAMS.join(' '),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function formatTimerHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map(v => String(v).padStart(2, '0')).join(':')
}

function NgramNumberInput({
  id,
  label,
  min,
  max,
  value,
  onCommit,
}: {
  id: string
  label: string
  min: number
  max: number
  value: number
  onCommit: (next: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="ngram-number-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        className="modal-input font-mono-tabular"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={e => {
          const { value: raw, valueAsNumber } = e.currentTarget
          setDraft(raw)
          if (Number.isInteger(valueAsNumber) && valueAsNumber >= min && valueAsNumber <= max) {
            onCommit(valueAsNumber)
          }
        }}
        onBlur={() => {
          if (draft !== null && draft.trim() !== '') onCommit(clampInt(draft, min, max, value))
          setDraft(null)
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </div>
  )
}

function sourcePool(source: NgramSource, customText: string): readonly string[] {
  if (source === 'bigrams') return BIGRAMS
  if (source === 'trigrams') return TRIGRAMS
  if (source === 'tetragrams') return TETRAGRAMS
  if (source === 'words') return NGRAM_WORDS
  const custom = customText.trim().split(/\s+/).filter(Boolean)
  return custom.length ? custom : DEFAULT_CUSTOM_NGRAMS
}

export function NgramTypePage() {
  const { theme } = useTyperoTheme()
  const [settings, setSettings] = useState<NgramSettings>(readNgramSettings)
  const [lessons, setLessons] = useState<string[]>(() =>
    generateNgramLessons(
      sourcePool(settings.source, settings.customText),
      settings.scope,
      settings.combination,
      settings.repetition,
      settings.source === 'custom',
    ),
  )
  const [lessonIndex, setLessonIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [hits, setHits] = useState({ correct: 0, wrong: 0 })
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [liveTick, setLiveTick] = useState(0)
  const [activeTimerSeconds, setActiveTimerSeconds] = useState(0)
  const [wpms, setWpms] = useState<number[]>([])
  const [lastResult, setLastResult] = useState<{ wpm: number; accuracy: number } | null>(null)
  const [outcome, setOutcome] = useState<{ kind: 'pass' | 'fail' | 'invalid'; message: string } | null>(null)
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [customDraft, setCustomDraft] = useState(settings.customText)
  const [customError, setCustomError] = useState('')
  const [caretPos, setCaretPos] = useState({ x: 0, y: 0, height: 34 })

  const promptRef = useRef<HTMLDivElement>(null)
  const charsWrapRef = useRef<HTMLDivElement>(null)
  const customAreaRef = useRef<HTMLTextAreaElement>(null)
  const outcomeTimerRef = useRef<number | null>(null)
  const startedRunRef = useRef(false)
  const hitsRef = useRef({ correct: 0, wrong: 0 })
  const antiCheatRef = useRef<AntiCheatSession>(new AntiCheatSession())

  const currentLesson = lessons[lessonIndex] ?? lessons[0] ?? ''

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
      window.dispatchEvent(new CustomEvent('typero:save', { detail: STORAGE_KEY }))
    } catch {}
  }, [settings])

  const rebuildLessons = useCallback((next: NgramSettings) => {
    const generated = generateNgramLessons(
      sourcePool(next.source, next.customText),
      next.scope,
      next.combination,
      next.repetition,
      next.source === 'custom',
    )
    setLessons(generated)
    setLessonIndex(0)
    setTyped('')
    hitsRef.current = { correct: 0, wrong: 0 }
    setHits({ correct: 0, wrong: 0 })
    setStartedAt(null)
    startedRunRef.current = false
    antiCheatRef.current.dispose()
  }, [])

  const resetCurrentLesson = useCallback((clearBanner = true) => {
    setTyped('')
    hitsRef.current = { correct: 0, wrong: 0 }
    setHits({ correct: 0, wrong: 0 })
    setStartedAt(null)
    startedRunRef.current = false
    antiCheatRef.current.dispose()
    if (clearBanner) setOutcome(null)
  }, [])

  const patchSettings = useCallback((patch: Partial<NgramSettings>, regenerate = true) => {
    setSettings(prev => {
      const next = { ...prev, ...patch }
      if (regenerate) rebuildLessons(next)
      return next
    })
  }, [rebuildLessons])

  // Accumulate active typing time and live WPM while a lesson is underway
  useEffect(() => {
    if (startedAt === null) return
    const timer = window.setInterval(() => {
      setLiveTick(t => t + 1)
      setActiveTimerSeconds(sec => sec + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [startedAt])

  const triggerOutcome = useCallback((kind: 'pass' | 'fail' | 'invalid', message: string) => {
    if (outcomeTimerRef.current !== null) window.clearTimeout(outcomeTimerRef.current)
    setOutcome({ kind, message })
    if (kind !== 'invalid') {
      outcomeTimerRef.current = window.setTimeout(() => {
        setOutcome(null)
      }, kind === 'pass' ? 1800 : 3200)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (outcomeTimerRef.current !== null) window.clearTimeout(outcomeTimerRef.current)
    }
  }, [])

  // Measure caret relative to the monospace prompt wrapper
  const measureCaret = useCallback(() => {
    const wrap = charsWrapRef.current
    if (!wrap) return
    const wrapRect = wrap.getBoundingClientRect()
    const targetIdx = Math.min(typed.length, currentLesson.length)
    const nodes = wrap.querySelectorAll<HTMLElement>('[data-ngram-char]')
    const glyph = nodes[targetIdx] ?? nodes[nodes.length - 1]
    if (!glyph) return
    const rect = glyph.getBoundingClientRect()
    const atEnd = targetIdx >= currentLesson.length && nodes.length > 0
    setCaretPos({
      x: (atEnd ? rect.right : rect.left) - wrapRect.left,
      y: rect.top - wrapRect.top,
      height: Math.max(24, rect.height),
    })
  }, [typed.length, currentLesson])

  useLayoutEffect(() => {
    measureCaret()
  }, [measureCaret])

  useEffect(() => {
    const wrap = charsWrapRef.current
    const observer = wrap && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => measureCaret())
      : null
    if (wrap && observer) observer.observe(wrap)
    void document.fonts?.ready.then(() => measureCaret())
    return () => observer?.disconnect()
  }, [measureCaret])

  // Keyboard engine for direct typing without an input box
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!isTrustedInputEvent(event)) return
      if (customModalOpen || event.defaultPrevented || event.isComposing || document.querySelector('[data-typero-overlay][data-open], dialog[open]')) {
        return
      }
      const active = document.activeElement as HTMLElement | null
      const target = event.target as HTMLElement | null
      const isFormInput = (el: HTMLElement | null) =>
        Boolean(el && (el.matches('input, textarea, select') || el.isContentEditable))
      if (isFormInput(active) || isFormInput(target)) return

      if (event.key === 'Tab' || event.key === 'Escape') {
        event.preventDefault()
        resetCurrentLesson(true)
        promptRef.current?.focus({ preventScroll: true })
        return
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return

      if (event.key === 'Backspace') {
        event.preventDefault()
        antiCheatRef.current.recordKeyDown(event)
        if (typed.length > 0) setTyped(prev => prev.slice(0, -1))
        return
      }

      if (event.key.length !== 1) return
      event.preventDefault()

      // Ignore accidental space before the first character of the lesson
      if (typed.length === 0 && event.key === ' ') return

      antiCheatRef.current.recordKeyDown(event)

      if (target && target.closest('button, a, [role="radio"], [role="switch"]')) {
        target.blur()
        promptRef.current?.focus({ preventScroll: true })
      }

      let runStart = startedAt
      if (runStart === null) {
        runStart = performance.now()
        setStartedAt(runStart)
        if (settings.soundEnabled) unlockTypeAudio()
        if (!startedRunRef.current) {
          startedRunRef.current = true
          window.TyperoProgress?.start?.('ngram')
        }
      }

      const expected = currentLesson[typed.length] ?? ''
      const isCorrect = event.key === expected
      const nextHits = {
        correct: hitsRef.current.correct + (isCorrect ? 1 : 0),
        wrong: hitsRef.current.wrong + (isCorrect ? 0 : 1),
      }
      hitsRef.current = nextHits
      setHits(nextHits)

      if (settings.soundEnabled) {
        playTypeSound(isCorrect ? 'click' : 'soft', 45)
      }

      const nextTyped = typed + event.key
      if (nextTyped.length < currentLesson.length) {
        setTyped(nextTyped)
        return
      }

      const elapsedMs = Math.max(350, performance.now() - runStart)
      const wpm = Math.round((currentLesson.length / 5) / (elapsedMs / 60000))
      const totalHits = nextHits.correct + nextHits.wrong
      const accuracy = totalHits > 0 ? Math.round((nextHits.correct / totalHits) * 100) : 100

      const verdict = antiCheatRef.current.evaluate({
        mode: `ngram · ${settings.source}`,
        netWpm: wpm,
        rawWpm: wpm,
        accuracy,
        elapsedMs,
        charCount: currentLesson.length,
        wordCount: currentLesson.split(/\s+/).length,
        correctChars: nextHits.correct,
        incorrectChars: nextHits.wrong,
        expectedKeystrokes: totalHits,
      })

      if (!verdict.valid) {
        const msg = verdict.message || BOT_SAVE_FAILED_MESSAGE
        window.TyperoFeedback?.(msg)
        triggerOutcome('invalid', msg)
        if (verdict.reason !== 'account_banned') {
          void window.TyperoCloudSubmit?.({
            mode: 'ngram',
            submode: settings.source,
            durationMs: Math.round(elapsedMs),
            correctChars: nextHits.correct,
            incorrectChars: nextHits.wrong,
            typedChars: totalHits,
            expectedKeystrokes: totalHits,
            wpm,
            rawWpm: wpm,
            accuracy,
            telemetry: verdict.telemetry,
          })
        }
        resetCurrentLesson(false)
        return
      }

      setLastResult({ wpm, accuracy })

      if (wpm >= settings.minWpm && accuracy >= settings.minAccuracy) {
        const runId = `ngram-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
        if (settings.soundEnabled) playTypeSound('beep', 42)
        setWpms(prev => [...prev, wpm])
        triggerOutcome('pass', `Passed · ${wpm} WPM · ${accuracy}%`)
        window.TyperoProgress?.record?.({
          id: runId,
          wpm,
          rawWpm: wpm,
          accuracy,
          ms: Math.round(elapsedMs),
          chars: { correct: nextHits.correct, incorrect: nextHits.wrong, extra: 0, missed: 0 },
          mode: `ngram · ${settings.source}`,
        })
        void window.TyperoCloudSubmit?.({
          runId,
          mode: 'ngram',
          submode: settings.source,
          durationMs: Math.round(elapsedMs),
          correctChars: nextHits.correct,
          incorrectChars: nextHits.wrong,
          typedChars: totalHits,
          expectedKeystrokes: totalHits,
          wpm,
          rawWpm: wpm,
          accuracy,
          telemetry: verdict.telemetry,
        })

        resetCurrentLesson(false)
        if (lessonIndex + 1 < lessons.length) {
          setLessonIndex(lessonIndex + 1)
        } else {
          rebuildLessons(settings)
        }
      } else {
        if (settings.soundEnabled) playTypeSound('damage', 35)
        triggerOutcome(
          'fail',
          `Threshold missed — re-type to pass (${wpm} WPM · ${accuracy}%, need ${settings.minWpm} WPM · ${settings.minAccuracy}%)`,
        )
        resetCurrentLesson(false)
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (isTrustedInputEvent(event)) antiCheatRef.current.recordKeyUp(event)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [
    customModalOpen,
    typed,
    startedAt,
    currentLesson,
    lessonIndex,
    lessons.length,
    settings,
    resetCurrentLesson,
    triggerOutcome,
    rebuildLessons,
  ])

  const liveStats = useMemo(() => {
    void liveTick
    if (startedAt !== null && typed.length > 0) {
      const elapsedMs = Math.max(400, performance.now() - startedAt)
      const wpm = Math.round((hits.correct / 5) / (elapsedMs / 60000))
      const total = hits.correct + hits.wrong
      const acc = total > 0 ? Math.round((hits.correct / total) * 100) : 100
      return { wpm, accuracy: acc }
    }
    return lastResult
  }, [startedAt, typed.length, hits, lastResult, liveTick])

  const averageWpm = useMemo(() => {
    if (!wpms.length) return null
    return Math.round(wpms.reduce((sum, n) => sum + n, 0) / wpms.length)
  }, [wpms])

  function handleSourceChange(value: string) {
    const nextSource = value as NgramSource
    patchSettings({ source: nextSource })
    if (nextSource === 'custom') {
      setCustomDraft(settings.customText)
      setCustomError('')
      setCustomModalOpen(true)
      requestAnimationFrame(() => customAreaRef.current?.focus())
    }
  }

  function submitCustomNgrams(event: FormEvent) {
    event.preventDefault()
    const tokens = clampCustomInputText(customDraft).trim().split(/\s+/).filter(Boolean).slice(0, 500)
    if (!tokens.length) {
      setCustomError('Enter at least one space-separated ngram or word.')
      return
    }
    const normalized = tokens.join(' ')
    setCustomModalOpen(false)
    patchSettings({ source: 'custom', customText: normalized })
    requestAnimationFrame(() => promptRef.current?.focus({ preventScroll: true }))
  }

  function goPrevLesson() {
    resetCurrentLesson(true)
    setLessonIndex(i => Math.max(0, i - 1))
    promptRef.current?.focus({ preventScroll: true })
  }

  function goNextLesson() {
    resetCurrentLesson(true)
    if (lessonIndex + 1 < lessons.length) {
      setLessonIndex(lessonIndex + 1)
    } else {
      rebuildLessons(settings)
    }
    promptRef.current?.focus({ preventScroll: true })
  }

  // Group characters by word token so phrases wrap cleanly between chunks, never mid-chunk
  const wordTokens = useMemo(() => {
    const tokens: { chars: { ch: string; index: number }[]; spaceIndex: number | null }[] = []
    let cursor = 0
    const parts = currentLesson.split(' ')
    parts.forEach((word, pIdx) => {
      const chars = word.split('').map(ch => {
        const index = cursor++
        return { ch, index }
      })
      const spaceIndex = pIdx < parts.length - 1 ? cursor++ : null
      tokens.push({ chars, spaceIndex })
    })
    return tokens
  }, [currentLesson])

  return (
    <section className="ngram-page" aria-label="Ngram Type chunk practice">
      <header className="ngram-topbar">
        <div className="ngram-topbar-left">
          <GlassButton
            material="tinted"
            className="glass-neutral"
            size="sm"
            onClick={() => location.assign(hrefs.learn)}
          >
            « Back to Learn
          </GlassButton>
          <span className="ngram-timer font-mono-tabular" aria-label="Session active typing time">
            {formatTimerHms(activeTimerSeconds)}
          </span>
        </div>

        <div className="ngram-topbar-right">
          <Switch
            label="Sound"
            size="sm"
            theme={theme}
            color={theme === 'dark' ? '#fa243c' : '#18181b'}
            checked={settings.soundEnabled}
            onChange={checked => patchSettings({ soundEnabled: checked }, false)}
          />
        </div>
      </header>

      <BentoPanel className="ngram-config-card" aria-label="Ngram generator settings">
        <div className="ngram-tabs-row">
          <div className="ngram-control-block">
            <span className="ngram-control-label">Source</span>
            <div className="ngram-source-wrap">
              <GlassTabs
                key={`ngram-src-${theme}`}
                options={SOURCE_OPTIONS}
                value={settings.source}
                size="sm"
                aria-label="Ngram source"
                highlightClassName="glass-lens-color"
                onValueChange={handleSourceChange}
              />
              {settings.source === 'custom' && (
                <GlassButton
                  material="tinted"
                  className="glass-neutral"
                  size="sm"
                  onClick={() => {
                    setCustomDraft(settings.customText)
                    setCustomError('')
                    setCustomModalOpen(true)
                    requestAnimationFrame(() => customAreaRef.current?.focus())
                  }}
                >
                  Edit custom
                </GlassButton>
              )}
            </div>
          </div>

          <div className="ngram-control-block" data-disabled={settings.source === 'custom' || undefined}>
            <span className="ngram-control-label">Scope</span>
            <GlassTabs
              key={`ngram-scope-${theme}`}
              options={SCOPE_OPTIONS}
              value={String(settings.scope)}
              size="sm"
              aria-label="Ngram frequency scope"
              highlightClassName="glass-lens-color"
              onValueChange={v => patchSettings({ scope: clampInt(v, 50, 200, 50) as NgramScope })}
            />
          </div>
        </div>

        <div className="ngram-params-grid">
          <NgramNumberInput
            id="ngram-combination"
            label="Combination"
            min={1}
            max={10}
            value={settings.combination}
            onCommit={combination => patchSettings({ combination })}
          />
          <NgramNumberInput
            id="ngram-repetition"
            label="Repetition"
            min={1}
            max={10}
            value={settings.repetition}
            onCommit={repetition => patchSettings({ repetition })}
          />
          <NgramNumberInput
            id="ngram-threshold-wpm"
            label="WPM"
            min={1}
            max={300}
            value={settings.minWpm}
            onCommit={minWpm => patchSettings({ minWpm }, false)}
          />
          <NgramNumberInput
            id="ngram-threshold-acc"
            label="Accuracy (%)"
            min={1}
            max={100}
            value={settings.minAccuracy}
            onCommit={minAccuracy => patchSettings({ minAccuracy }, false)}
          />
        </div>
      </BentoPanel>

      <BentoPanel
        className="ngram-stage-card"
        data-outcome={outcome?.kind}
        aria-label="Lesson typing area"
      >
        <div className="ngram-lesson-bar">
          <GlassButton
            material="tinted"
            className="glass-neutral"
            size="sm"
            disabled={lessonIndex === 0}
            onClick={goPrevLesson}
          >
            ← Prev
          </GlassButton>
          <span className="ngram-lesson-counter font-mono-tabular">
            Lesson {lessonIndex + 1} / {lessons.length}
          </span>
          <div className="ngram-lesson-actions">
            <GlassButton
              material="tinted"
              className="glass-neutral"
              size="sm"
              onClick={goNextLesson}
            >
              Next →
            </GlassButton>
            <button
              type="button"
              className="monkey-restart-btn"
              onClick={() => {
                resetCurrentLesson(true)
                promptRef.current?.focus({ preventScroll: true })
              }}
            >
              <kbd>Tab</kbd> reset
            </button>
          </div>
        </div>

        <div
          ref={promptRef}
          className="ngram-prompt-stage"
          tabIndex={0}
          role="region"
          aria-label="Ngram chunk prompt. Start typing directly on screen. Press Tab or Esc to reset."
          onClick={() => promptRef.current?.focus({ preventScroll: true })}
          onPaste={e => e.preventDefault()}
          onDrop={e => e.preventDefault()}
          onBeforeInput={e => {
            if (isBulkInputInjection(e.nativeEvent as InputEvent)) e.preventDefault()
          }}
        >
          <div ref={charsWrapRef} className="ngram-chars-wrap font-mono-tabular">
            <i
              className={`ngram-caret${startedAt !== null ? ' is-active' : ''}`}
              style={{
                transform: `translate3d(${caretPos.x}px, ${caretPos.y}px, 0)`,
                height: `${caretPos.height}px`,
              }}
              aria-hidden="true"
            />
            {wordTokens.map((tok, wIdx) => (
              <span key={wIdx} className="ngram-token">
                {tok.chars.map(({ ch, index }) => {
                  const status = index < typed.length
                    ? typed[index] === ch
                      ? 'is-correct'
                      : 'is-incorrect'
                    : 'is-untyped'
                  return (
                    <span key={index} data-ngram-char={index} className={`ngram-char ${status}`}>
                      {ch}
                    </span>
                  )
                })}
                {tok.spaceIndex !== null && (
                  <span
                    data-ngram-char={tok.spaceIndex}
                    className={`ngram-char ngram-space ${
                      tok.spaceIndex < typed.length
                        ? typed[tok.spaceIndex] === ' '
                          ? 'is-correct'
                          : 'is-incorrect'
                        : 'is-untyped'
                    }`}
                  >
                    {' '}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>

        <p
          role={outcome?.kind === 'invalid' ? 'alert' : 'status'}
          aria-live="polite"
          className={
            outcome?.kind === 'invalid'
              ? 'anticheat-banner'
              : `ngram-outcome-banner${outcome ? ` is-${outcome.kind}` : ''}`
          }
        >
          {outcome?.message ?? 'Type the chunks above directly — reach your WPM and accuracy targets to advance.'}
        </p>
      </BentoPanel>

      <BentoPanel className="ngram-stats-footer font-mono-tabular" aria-label="Session performance metrics">
        <div className="ngram-stat-cell">
          <span>WPM</span>
          <strong>{liveStats ? liveStats.wpm : '—'}</strong>
        </div>
        <div className="ngram-stat-cell">
          <span>Accuracy</span>
          <strong>{liveStats ? `${liveStats.accuracy}%` : '—'}</strong>
        </div>
        <div className="ngram-stat-cell">
          <span>Average WPM</span>
          <strong>{averageWpm !== null ? averageWpm : '—'}</strong>
        </div>
      </BentoPanel>

      <GlassModal
        title="Custom Ngrams"
        open={customModalOpen}
        setOpen={open => {
          setCustomModalOpen(open)
          if (!open) requestAnimationFrame(() => promptRef.current?.focus({ preventScroll: true }))
        }}
      >
        <p className="modal-help">
          Enter space- or newline-separated ngrams or words to practice as custom chunk drills.
        </p>
        <form onSubmit={submitCustomNgrams} className="ngram-custom-form" noValidate>
          <textarea
            ref={customAreaRef}
            className="modal-input monkey-custom-textarea font-mono-tabular"
            aria-label="Custom ngrams list"
            value={customDraft}
            onChange={e => {
              setCustomDraft(e.target.value)
              setCustomError('')
            }}
            rows={5}
          />
          {customError && <p className="modal-error" role="alert">{customError}</p>}
          <div className="modal-actions">
            <GlassButton
              type="button"
              material="tinted"
              className="glass-neutral"
              onClick={() => setCustomModalOpen(false)}
            >
              Cancel
            </GlassButton>
            <GlassButton type="submit" material="tinted" className="glass-primary">
              Apply custom ngrams
            </GlassButton>
          </div>
        </form>
      </GlassModal>
    </section>
  )
}
