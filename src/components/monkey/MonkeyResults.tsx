import { useMemo, useState } from 'react'
import { INVALIDATED_MESSAGE } from '@/lib/antiCheat'
import { GlassButton } from '@/components/liquid-glass'
import { BentoPanel } from '@/components/layout/BentoPanel'

export interface MonkeySamplePoint {
  second: number
  net: number
  raw: number
  errors: number
}

export interface MonkeyCompletedResult {
  wpm: number
  rawWpm: number
  accuracy: number
  consistency: number
  elapsedMs: number
  chars: { correct: number; incorrect: number; extra: number; missed: number }
  testType: string
  quoteSource?: string
  points: MonkeySamplePoint[]
  failure?: string
  invalidated?: boolean
  invalidReason?: string
}

export function MonkeyResults({
  result,
  decimals = false,
  onNextTest,
  onRepeatTest,
}: {
  result: MonkeyCompletedResult
  decimals?: boolean
  onNextTest: () => void
  onRepeatTest: () => void
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const display = (value: number) => decimals ? value.toFixed(2) : Math.round(value).toString()

  const points = useMemo(() => {
    if (result.points.length >= 2) return result.points
    const only = result.points[0] ?? { second: 1, net: result.wpm, raw: result.rawWpm, errors: 0 }
    return [
      { second: 0, net: Math.round(only.net * 0.85), raw: Math.round(only.raw * 0.85), errors: 0 },
      only,
    ]
  }, [result])

  const inspectedIdx = hoverIdx ?? points.length - 1
  const inspected = points[Math.min(inspectedIdx, points.length - 1)]

  const chart = useMemo(() => {
    const W = 720
    const H = 188
    const padX = 24
    const padY = 18
    const plotW = W - padX * 2
    const plotH = H - padY * 2
    const maxVal = Math.max(30, ...points.map(p => Math.max(p.raw, p.net)))

    const x = (i: number) => padX + (plotW * i) / Math.max(1, points.length - 1)
    const y = (v: number) => padY + plotH - (plotH * v) / maxVal

    const buildPath = (field: 'net' | 'raw') =>
      points
        .map((p, i) => {
          if (i === 0) return `M ${x(0).toFixed(1)} ${y(p[field]).toFixed(1)}`
          const mid = (x(i - 1) + x(i)) / 2
          return `C ${mid.toFixed(1)} ${y(points[i - 1][field]).toFixed(1)} ${mid.toFixed(1)} ${y(p[field]).toFixed(1)} ${x(i).toFixed(1)} ${y(p[field]).toFixed(1)}`
        })
        .join(' ')

    const netPath = buildPath('net')
    const rawPath = buildPath('raw')
    const areaPath = `${netPath} L ${x(points.length - 1).toFixed(1)} ${(padY + plotH).toFixed(1)} L ${x(0).toFixed(1)} ${(padY + plotH).toFixed(1)} Z`

    return { W, H, padX, padY, plotW, plotH, maxVal, x, y, netPath, rawPath, areaPath }
  }, [points])

  async function copySummary() {
    const summary = [
      `Typero — ${display(result.wpm)} WPM | ${display(result.accuracy)}% accuracy`,
      `Raw: ${display(result.rawWpm)} WPM | Consistency: ${display(result.consistency)}%`,
      `Characters: ${result.chars.correct}/${result.chars.incorrect}/${result.chars.extra}/${result.chars.missed}`,
      `Test: ${result.testType}${result.quoteSource ? ` (${result.quoteSource})` : ''}`,
    ].join('\n')

    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)
      window.TyperoFeedback?.('Result copied to clipboard')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      window.TyperoFeedback?.('Clipboard permission unavailable')
    }
  }

  return (
    <section className="monkey-results" aria-label="Test results">
      {result.invalidated && (
        <p className="anticheat-banner" role="alert">
          {result.invalidReason ?? INVALIDATED_MESSAGE}
        </p>
      )}
      {!result.invalidated && result.failure && <p className="monkey-error-box" role="status">Test failed. {result.failure}</p>}
      <div className="monkey-results-grid">
        <BentoPanel className="monkey-hero-stat">
          <div className="monkey-stat-pair">
            <div>
              <span className="monkey-stat-label">wpm</span>
              <div className="monkey-wpm-giant">{display(result.wpm)}</div>
            </div>
            <div>
              <span className="monkey-stat-label">acc</span>
              <div className="monkey-acc-giant">{display(result.accuracy)}%</div>
            </div>
          </div>

          <dl className="monkey-substats">
            <div>
              <dt>raw</dt>
              <dd>{display(result.rawWpm)}</dd>
            </div>
            <div>
              <dt>consistency</dt>
              <dd>{display(result.consistency)}%</dd>
            </div>
            <div>
              <dt>characters</dt>
              <dd title="correct / incorrect / extra / missed">
                {result.chars.correct}/{result.chars.incorrect}/{result.chars.extra}/{result.chars.missed}
              </dd>
            </div>
            <div>
              <dt>time</dt>
              <dd>{Math.max(1, Math.round(result.elapsedMs / 1000))}s</dd>
            </div>
          </dl>

          <div className="monkey-test-meta">
            <div>
              <span className="monkey-stat-label">test type</span>
              <p>{result.testType}</p>
            </div>
            {result.quoteSource && (
              <div>
                <span className="monkey-stat-label">source</span>
                <p>{result.quoteSource}</p>
              </div>
            )}
          </div>
        </BentoPanel>

        <BentoPanel className="monkey-chart-panel">
          <div className="monkey-chart-head">
            <span className="monkey-stat-label">wpm / raw / errors</span>
            <output className="monkey-chart-readout">
              {inspected.second}s · {display(inspected.net)} wpm · {display(inspected.raw)} raw · {inspected.errors} err
            </output>
          </div>
          <svg
            className="monkey-chart-svg"
            viewBox={`0 0 ${chart.W} ${chart.H}`}
            role="img"
            aria-label="WPM, raw speed, and error history"
            onPointerMove={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              const relX = ((event.clientX - rect.left) / Math.max(1, rect.width)) * chart.W
              const norm = (relX - chart.padX) / Math.max(1, chart.plotW)
              const idx = Math.max(0, Math.min(points.length - 1, Math.round(norm * (points.length - 1))))
              setHoverIdx(idx)
            }}
            onPointerLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="monkeyWpmFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff375f" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#ff375f" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75, 1].map(frac => (
              <line
                key={frac}
                x1={chart.padX}
                x2={chart.W - chart.padX}
                y1={chart.y(chart.maxVal * frac)}
                y2={chart.y(chart.maxVal * frac)}
                className="monkey-chart-grid"
              />
            ))}
            <path d={chart.areaPath} fill="url(#monkeyWpmFill)" />
            <path d={chart.rawPath} fill="none" className="monkey-chart-raw" />
            <path d={chart.netPath} fill="none" className="monkey-chart-net" />
            {points.map((pt, idx) =>
              pt.errors > 0 ? (
                <text
                  key={idx}
                  x={chart.x(idx)}
                  y={Math.min(chart.H - 6, chart.y(pt.net) + 14)}
                  textAnchor="middle"
                  className="monkey-chart-err"
                >
                  ×
                </text>
              ) : null,
            )}
            <line
              x1={chart.x(inspectedIdx)}
              x2={chart.x(inspectedIdx)}
              y1={chart.padY}
              y2={chart.padY + chart.plotH}
              className="monkey-chart-cursor"
            />
            <circle cx={chart.x(inspectedIdx)} cy={chart.y(inspected.net)} r="4" fill="#ff375f" />
          </svg>
        </BentoPanel>
      </div>

      <div className="monkey-result-actions">
        <GlassButton material="tinted" className="glass-primary" onClick={onNextTest}>
          Next Test <kbd>Tab</kbd>
        </GlassButton>
        <GlassButton material="tinted" className="glass-neutral" onClick={onRepeatTest}>
          Repeat Test
        </GlassButton>
        <GlassButton material="tinted" className="glass-neutral" onClick={() => void copySummary()}>
          {copied ? 'Copied' : 'Copy Result'}
        </GlassButton>
        <a className="monkey-progress-link" href="/progress">
          View Progress →
        </a>
      </div>
    </section>
  )
}
