import { useMemo, useState } from 'react'
import { BentoPanel } from '@/components/layout/BentoPanel'
import {
  buildDailySeries,
  buildWpmHistogram,
  computeSpeedSlopePerHour,
  type ProfileSession,
} from '@/lib/profileStats'

function rollingAverage(values: number[], windowSize: number): number[] {
  return values.map((_, idx) => {
    const start = Math.max(0, idx - windowSize + 1)
    const slice = values.slice(start, idx + 1)
    return slice.reduce((a, b) => a + b, 0) / slice.length
  })
}

export function ProfileCharts({ sessionsNewestFirst }: { sessionsNewestFirst: ProfileSession[] }) {
  const [showSpeed, setShowSpeed] = useState(true)
  const [showAccuracy, setShowAccuracy] = useState(true)
  const [showAvg10, setShowAvg10] = useState(true)
  const [showAvg100, setShowAvg100] = useState(false)

  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [hoverHistIdx, setHoverHistIdx] = useState<number | null>(null)
  const [hoverDayIdx, setHoverDayIdx] = useState<number | null>(null)

  const ordered = useMemo(() => [...sessionsNewestFirst].reverse(), [sessionsNewestFirst])
  const histogram = useMemo(() => buildWpmHistogram(sessionsNewestFirst), [sessionsNewestFirst])
  const dailySeries = useMemo(() => buildDailySeries(sessionsNewestFirst, 21), [sessionsNewestFirst])
  const slopePerHour = useMemo(() => computeSpeedSlopePerHour(ordered), [ordered])

  const lineModel = useMemo(() => {
    const W = 820
    const H = 230
    const padL = 36
    const padR = 38
    const padT = 18
    const padB = 26
    const plotW = W - padL - padR
    const plotH = H - padT - padB
    const wpms = ordered.map(s => s.wpm)
    const accs = ordered.map(s => s.accuracy)
    const avg10 = rollingAverage(wpms, 10)
    const avg100 = rollingAverage(wpms, 100)

    const pbLine: number[] = []
    let peak = 0
    for (const w of wpms) {
      peak = Math.max(peak, w)
      pbLine.push(peak)
    }

    const maxWpm = Math.max(40, ...wpms, 10)
    const x = (i: number) => (ordered.length <= 1 ? padL + plotW / 2 : padL + (plotW * i) / (ordered.length - 1))
    const yWpm = (v: number) => padT + plotH - (plotH * v) / maxWpm
    const yAcc = (v: number) => padT + plotH - (plotH * Math.max(0, Math.min(100, v))) / 100

    const smoothPath = (vals: number[], yFn: (v: number) => number) =>
      vals
        .map((v, i) => {
          if (i === 0) return `M ${x(0).toFixed(1)} ${yFn(v).toFixed(1)}`
          const mid = (x(i - 1) + x(i)) / 2
          return `C ${mid.toFixed(1)} ${yFn(vals[i - 1]).toFixed(1)} ${mid.toFixed(1)} ${yFn(v).toFixed(1)} ${x(i).toFixed(1)} ${yFn(v).toFixed(1)}`
        })
        .join(' ')

    const stepPath = (vals: number[]) =>
      vals
        .map((v, i) => {
          if (i === 0) return `M ${x(0).toFixed(1)} ${yWpm(v).toFixed(1)}`
          return `H ${x(i).toFixed(1)} V ${yWpm(v).toFixed(1)}`
        })
        .join(' ')

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      maxWpm,
      x,
      yWpm,
      yAcc,
      wpmPath: smoothPath(wpms, yWpm),
      accPath: smoothPath(accs, yAcc),
      avg10Path: smoothPath(avg10, yWpm),
      avg100Path: smoothPath(avg100, yWpm),
      pbStepPath: stepPath(pbLine),
    }
  }, [ordered])

  const inspected = ordered.length > 0 ? ordered[hoverIdx ?? ordered.length - 1] : null

  return (
    <div className="profile-charts-stack">
      <BentoPanel className="profile-chart-card profile-line-card" aria-label="WPM and accuracy trend">
        <div className="profile-chart-header">
          <div>
            <h3>Speed &amp; Accuracy Over Time</h3>
            <p className="muted font-mono-tabular">
              {slopePerHour !== null
                ? `Speed change per hour spent typing: ${slopePerHour >= 0 ? '+' : ''}${slopePerHour} WPM / hr`
                : 'Speed change per hour spent typing: Finish 3+ sessions to calculate'}
            </p>
          </div>
          {inspected && (
            <div className="profile-hover-readout font-mono-tabular" role="status">
              <strong>{inspected.wpm} WPM</strong> · {inspected.rawWpm} raw · {inspected.accuracy}% acc · {inspected.mode} ({inspected.details}) ·{' '}
              {new Date(inspected.date).toLocaleDateString()}
            </div>
          )}
        </div>

        {ordered.length === 0 ? (
          <p className="profile-empty-chart muted">No sessions recorded in this filter yet.</p>
        ) : (
          <svg
            className="profile-svg-chart"
            viewBox={`0 0 ${lineModel.W} ${lineModel.H}`}
            role="img"
            aria-label="WPM and accuracy over time"
            onPointerMove={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * lineModel.W
              const norm = (relX - lineModel.padL) / Math.max(1, lineModel.plotW)
              const idx = Math.max(0, Math.min(ordered.length - 1, Math.round(norm * (ordered.length - 1))))
              setHoverIdx(idx)
            }}
            onPointerLeave={() => setHoverIdx(null)}
          >
            {[0.25, 0.5, 0.75, 1].map(f => {
              const yPos = lineModel.padT + lineModel.plotH * (1 - f)
              return (
                <g key={f}>
                  <line x1={lineModel.padL} x2={lineModel.W - lineModel.padR} y1={yPos} y2={yPos} className="profile-grid-line" />
                  <text x={lineModel.padL - 6} y={yPos + 4} textAnchor="end" className="profile-axis-label">
                    {Math.round(lineModel.maxWpm * f)}
                  </text>
                  <text x={lineModel.W - lineModel.padR + 6} y={yPos + 4} textAnchor="start" className="profile-axis-label">
                    {Math.round(100 * f)}%
                  </text>
                </g>
              )
            })}

            {showSpeed && ordered.length > 1 && <path d={lineModel.pbStepPath} fill="none" className="profile-line-pb" />}
            {showAvg100 && ordered.length > 1 && <path d={lineModel.avg100Path} fill="none" className="profile-line-avg100" />}
            {showAvg10 && ordered.length > 1 && <path d={lineModel.avg10Path} fill="none" className="profile-line-avg10" />}
            {showAccuracy && ordered.length > 1 && <path d={lineModel.accPath} fill="none" className="profile-line-acc" />}
            {showSpeed && ordered.length > 1 && <path d={lineModel.wpmPath} fill="none" className="profile-line-speed" />}

            {ordered.length === 1 && (
              <>
                {showSpeed && <circle cx={lineModel.x(0)} cy={lineModel.yWpm(ordered[0].wpm)} r="4.5" fill="#ff375f" />}
                {showAccuracy && <circle cx={lineModel.x(0)} cy={lineModel.yAcc(ordered[0].accuracy)} r="4" className="profile-dot-acc" />}
              </>
            )}

            {inspected && (
              <>
                <line
                  x1={lineModel.x(hoverIdx ?? ordered.length - 1)}
                  x2={lineModel.x(hoverIdx ?? ordered.length - 1)}
                  y1={lineModel.padT}
                  y2={lineModel.padT + lineModel.plotH}
                  className="profile-hover-guide"
                />
                {showSpeed && (
                  <circle
                    cx={lineModel.x(hoverIdx ?? ordered.length - 1)}
                    cy={lineModel.yWpm(inspected.wpm)}
                    r="4.5"
                    fill="#ff375f"
                  />
                )}
                {showAccuracy && (
                  <circle
                    cx={lineModel.x(hoverIdx ?? ordered.length - 1)}
                    cy={lineModel.yAcc(inspected.accuracy)}
                    r="3.8"
                    className="profile-dot-acc"
                  />
                )}
              </>
            )}
          </svg>
        )}

        <div className="profile-chart-toggles" role="group" aria-label="Chart series toggles">
          <button type="button" className="profile-series-pill" aria-pressed={showSpeed} onClick={() => setShowSpeed(v => !v)}>
            <i className="dot dot-speed" aria-hidden="true" /> Speed
          </button>
          <button type="button" className="profile-series-pill" aria-pressed={showAccuracy} onClick={() => setShowAccuracy(v => !v)}>
            <i className="dot dot-acc" aria-hidden="true" /> Accuracy
          </button>
          <button type="button" className="profile-series-pill" aria-pressed={showAvg10} onClick={() => setShowAvg10(v => !v)}>
            <i className="dot dot-avg10" aria-hidden="true" /> Avg of 10
          </button>
          <button type="button" className="profile-series-pill" aria-pressed={showAvg100} onClick={() => setShowAvg100(v => !v)}>
            <i className="dot dot-avg100" aria-hidden="true" /> Avg of 100
          </button>
        </div>
      </BentoPanel>

      <div className="profile-charts-duo">
        <BentoPanel className="profile-chart-card" aria-label="WPM distribution histogram">
          <div className="profile-chart-header">
            <h3>WPM Distribution</h3>
            <span className="muted font-mono-tabular">
              {hoverHistIdx !== null
                ? `${histogram[hoverHistIdx].label} WPM · ${histogram[hoverHistIdx].count} sessions`
                : `${sessionsNewestFirst.length} total`}
            </span>
          </div>

          {sessionsNewestFirst.length === 0 ? (
            <p className="profile-empty-chart muted">No data yet.</p>
          ) : (
            <svg className="profile-svg-chart" viewBox="0 0 460 190" role="img" aria-label="WPM histogram" onMouseLeave={() => setHoverHistIdx(null)}>
              {(() => {
                const maxCount = Math.max(1, ...histogram.map(b => b.count))
                const colW = 36
                const gap = 4
                return histogram.map((b, i) => {
                  const barH = Math.max(b.count > 0 ? 4 : 1, (124 * b.count) / maxCount)
                  const x = 14 + i * (colW + gap)
                  const y = 148 - barH
                  return (
                    <g key={b.label} onMouseEnter={() => setHoverHistIdx(i)} className="profile-bar-group">
                      <rect x={x} y={y} width={colW} height={barH} rx="6" className={`profile-hist-bar${b.count === 0 ? ' is-zero' : ''}`} />
                      {b.count > 0 && (
                        <text x={x + colW / 2} y={y - 5} textAnchor="middle" className="profile-axis-label">
                          {b.count}
                        </text>
                      )}
                      <text x={x + colW / 2} y={168} textAnchor="middle" className="profile-axis-label">
                        {b.label}
                      </text>
                    </g>
                  )
                })
              })()}
            </svg>
          )}
        </BentoPanel>

        <BentoPanel className="profile-chart-card" aria-label="Daily typing time and average speed">
          <div className="profile-chart-header">
            <h3>Daily Typing Time &amp; Avg WPM</h3>
            <span className="muted font-mono-tabular">
              {hoverDayIdx !== null && dailySeries[hoverDayIdx]
                ? `${dailySeries[hoverDayIdx].label} · ${dailySeries[hoverDayIdx].minutes}m · ${dailySeries[hoverDayIdx].avgWpm} WPM`
                : `Last ${dailySeries.length} active days`}
            </span>
          </div>

          {dailySeries.length === 0 ? (
            <p className="profile-empty-chart muted">No daily activity yet.</p>
          ) : (
            <svg className="profile-svg-chart" viewBox="0 0 460 190" role="img" aria-label="Daily time and average WPM" onMouseLeave={() => setHoverDayIdx(null)}>
              {(() => {
                const maxMins = Math.max(2, ...dailySeries.map(d => d.minutes))
                const maxWpm = Math.max(40, ...dailySeries.map(d => d.avgWpm))
                const left = 26
                const right = 26
                const plotW = 460 - left - right
                const slot = plotW / Math.max(1, dailySeries.length)
                const barW = Math.min(26, Math.max(8, slot * 0.54))
                const cx = (i: number) => (dailySeries.length === 1 ? left + plotW / 2 : left + slot * i + slot / 2)
                const yWpm = (v: number) => 22 + 126 - (126 * v) / maxWpm
                const path = dailySeries
                  .map((d, i) => `${i === 0 ? 'M' : 'L'} ${cx(i).toFixed(1)} ${yWpm(d.avgWpm).toFixed(1)}`)
                  .join(' ')

                return (
                  <>
                    {dailySeries.map((d, i) => {
                      const barH = Math.max(4, (126 * d.minutes) / maxMins)
                      const x = cx(i) - barW / 2
                      const y = 148 - barH
                      return (
                        <g key={d.dayKey} onMouseEnter={() => setHoverDayIdx(i)}>
                          <rect x={x} y={y} width={barW} height={barH} rx="5" className="profile-daily-bar" />
                          {(i === 0 || i === dailySeries.length - 1 || i % Math.ceil(dailySeries.length / 5) === 0) && (
                            <text x={cx(i)} y={168} textAnchor="middle" className="profile-axis-label">
                              {d.label}
                            </text>
                          )}
                        </g>
                      )
                    })}
                    {dailySeries.length > 1 && <path d={path} fill="none" className="profile-line-speed" />}
                    {dailySeries.map((d, i) => (
                      <circle key={`pt-${d.dayKey}`} cx={cx(i)} cy={yWpm(d.avgWpm)} r="3.4" fill="#ff375f" />
                    ))}
                  </>
                )
              })()}
            </svg>
          )}
        </BentoPanel>
      </div>
    </div>
  )
}
