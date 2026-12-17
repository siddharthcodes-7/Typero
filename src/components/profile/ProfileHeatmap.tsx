import { useMemo, useState } from 'react'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { buildHeatmapGrid, type HeatmapDayCell, type ProfileSnapshot } from '@/lib/profileStats'

const PERIOD_OPTIONS = [
  { value: '12', label: 'Last 12 months' },
  { value: '6', label: 'Last 6 months' },
]

export function ProfileHeatmap({ snapshot }: { snapshot: ProfileSnapshot }) {
  const [period, setPeriod] = useState<'6' | '12'>('12')
  const [hovered, setHovered] = useState<HeatmapDayCell | null>(null)

  const grid = useMemo(
    () => buildHeatmapGrid(snapshot.sessions, snapshot.legacyDays, period === '6' ? 6 : 12),
    [snapshot.sessions, snapshot.legacyDays, period],
  )

  return (
    <BentoPanel className="profile-heatmap-card" aria-label="Activity heatmap">
      <div className="profile-heatmap-head">
        <div className="profile-heatmap-title">
          <h2>Activity</h2>
          <GlassSelect
            label={<span className="sr-only">Heatmap timeframe</span>}
            options={PERIOD_OPTIONS}
            value={period}
            onValueChange={(val: string | null) => setPeriod(val === '6' ? '6' : '12')}
            className="profile-heatmap-select"
          />
          <span className="muted font-mono-tabular">
            {grid.totalSessions} {grid.totalSessions === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        <div className="profile-heatmap-legend" aria-hidden="true">
          <span>less</span>
          <i data-level="0" />
          <i data-level="1" />
          <i data-level="2" />
          <i data-level="3" />
          <i data-level="4" />
          <span>more</span>
        </div>
      </div>

      <div className="profile-heatmap-scroll">
        <div className="profile-heatmap-months" style={{ gridTemplateColumns: `repeat(${grid.weeks.length}, minmax(10px, 1fr))` }}>
          {grid.weeks.map((_, idx) => {
            const match = grid.monthLabels.find(m => m.weekIdx === idx)
            return <span key={idx}>{match?.label ?? ''}</span>
          })}
        </div>

        <div
          className="profile-heatmap-grid"
          style={{ gridTemplateColumns: `repeat(${grid.weeks.length}, minmax(10px, 1fr))` }}
          onMouseLeave={() => setHovered(null)}
        >
          {grid.weeks.map((week, wIdx) => (
            <div key={wIdx} className="profile-heatmap-col">
              {week.map(cell => {
                const label = `${cell.dateLabel} · ${cell.sessions} ${cell.sessions === 1 ? 'session' : 'sessions'} · ${cell.minutes}m typing · Avg ${cell.avgWpm !== null ? `${cell.avgWpm} WPM` : '—'}`
                return (
                  <button
                    key={cell.key}
                    type="button"
                    className={`profile-heatmap-cell${!cell.inRange ? ' is-out' : ''}`}
                    data-level={cell.level}
                    aria-label={label}
                    onMouseEnter={() => setHovered(cell)}
                    onFocus={() => setHovered(cell)}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="profile-heatmap-tooltip font-mono-tabular" role="status">
        {hovered
          ? `${hovered.dateLabel} · ${hovered.sessions} ${hovered.sessions === 1 ? 'session' : 'sessions'} · ${hovered.minutes}m typing · Avg ${hovered.avgWpm !== null ? `${hovered.avgWpm} WPM` : '—'}`
          : 'Hover or focus a day cell to inspect daily activity.'}
      </p>
    </BentoPanel>
  )
}
