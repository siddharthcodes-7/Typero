import { useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { buildSessionsCsv, type ProfileSession, type SummaryMetricsGrid } from '@/lib/profileStats'

function CrownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-label="Personal best">
      <path d="M3 18h18v2H3v-2Zm0-2 2-10 5 4 2-6 2 6 5-4 2 10H3Z" />
    </svg>
  )
}

function fmt(val: number | null, suffix = ''): string {
  return val === null ? '—' : `${val}${suffix}`
}

export function ProfileMetricsAndHistory({
  metrics,
  sessions,
  username,
}: {
  metrics: SummaryMetricsGrid
  sessions: ProfileSession[]
  username: string
}) {
  const [visibleCount, setVisibleCount] = useState(15)

  function downloadCsv() {
    const csv = buildSessionsCsv(sessions)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `typero-${username}-sessions.csv`
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    window.TyperoFeedback?.(`Exported ${sessions.length} sessions to CSV`)
  }

  const visibleRows = sessions.slice(0, visibleCount)
  const hasMore = sessions.length > visibleCount

  return (
    <div className="profile-bottom-stack">
      <BentoPanel className="profile-metrics-card" aria-label="Detailed lifetime metrics">
        <h3>Detailed Metrics</h3>
        <div className="profile-metrics-grid font-mono-tabular">
          <div className="profile-metric-cell">
            <span>Highest WPM</span>
            <strong>{fmt(metrics.wpm.highest)}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average WPM</span>
            <strong>{fmt(metrics.wpm.average)}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average WPM (Last 10)</span>
            <strong>{fmt(metrics.wpm.last10)}</strong>
          </div>

          <div className="profile-metric-cell">
            <span>Highest Raw WPM</span>
            <strong>{fmt(metrics.rawWpm.highest)}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Raw WPM</span>
            <strong>{fmt(metrics.rawWpm.average)}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Raw WPM (Last 10)</span>
            <strong>{fmt(metrics.rawWpm.last10)}</strong>
          </div>

          <div className="profile-metric-cell">
            <span>Highest Accuracy</span>
            <strong>{fmt(metrics.accuracy.highest, '%')}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Accuracy</span>
            <strong>{fmt(metrics.accuracy.average, '%')}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Accuracy (Last 10)</span>
            <strong>{fmt(metrics.accuracy.last10, '%')}</strong>
          </div>

          <div className="profile-metric-cell">
            <span>Highest Consistency</span>
            <strong>{fmt(metrics.consistency.highest, '%')}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Consistency</span>
            <strong>{fmt(metrics.consistency.average, '%')}</strong>
          </div>
          <div className="profile-metric-cell">
            <span>Average Consistency (Last 10)</span>
            <strong>{fmt(metrics.consistency.last10, '%')}</strong>
          </div>
        </div>
      </BentoPanel>

      <BentoPanel className="profile-history-card" aria-label="Session history">
        <div className="profile-history-head">
          <div>
            <h3>Session History</h3>
            <p className="muted font-mono-tabular">
              Showing {visibleRows.length} of {sessions.length} filtered sessions
            </p>
          </div>
          <GlassButton
            material="tinted"
            className="glass-neutral"
            size="sm"
            disabled={sessions.length === 0}
            onClick={downloadCsv}
          >
            Export CSV
          </GlassButton>
        </div>

        {sessions.length === 0 ? (
          <p className="profile-empty-chart muted">Complete a typing test, code run, race, or Learn task to populate session history.</p>
        ) : (
          <div className="profile-table-wrap">
            <table className="profile-history-table">
              <thead>
                <tr>
                  <th scope="col">PB</th>
                  <th scope="col">Mode</th>
                  <th scope="col">WPM</th>
                  <th scope="col">Raw</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">Consistency</th>
                  <th scope="col">Chars</th>
                  <th scope="col">Details</th>
                  <th scope="col">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(s => (
                  <tr key={s.id}>
                    <td className="profile-pb-col">
                      {s.isPb ? <span className="profile-pb-crown" title="Personal best">{<CrownIcon />}</span> : <span className="muted">—</span>}
                    </td>
                    <td>
                      <span className="profile-mode-pill" data-mode={s.mode}>
                        {s.mode === 'type' ? 'Type' : s.mode === 'code' ? 'Code' : s.mode === 'race' ? 'Race' : 'Learn'}
                      </span>
                    </td>
                    <td className="font-mono-tabular">
                      <strong>{s.wpm}</strong>
                    </td>
                    <td className="font-mono-tabular">{s.rawWpm}</td>
                    <td className="font-mono-tabular">{s.accuracy}%</td>
                    <td className="font-mono-tabular">{s.consistency}%</td>
                    <td className="font-mono-tabular">{s.charsText}</td>
                    <td className="profile-details-col">{s.details}</td>
                    <td className="font-mono-tabular profile-date-col">
                      {new Date(s.date).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {hasMore && (
          <div className="profile-load-more">
            <GlassButton
              material="tinted"
              className="glass-neutral"
              size="sm"
              onClick={() => setVisibleCount(n => n + 15)}
            >
              Load More
            </GlassButton>
          </div>
        )}
      </BentoPanel>
    </div>
  )
}
