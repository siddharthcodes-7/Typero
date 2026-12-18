import { useMemo, useState } from 'react'
import { GlassTabs } from '@/components/liquid-glass'
import { ProfileCharts } from '@/components/profile/ProfileCharts'
import { ProfileHeatmap } from '@/components/profile/ProfileHeatmap'
import { ProfileHero } from '@/components/profile/ProfileHero'
import { ProfileMetricsAndHistory } from '@/components/profile/ProfileHistory'
import { ProfilePBs } from '@/components/profile/ProfilePBs'
import { useAuth } from '@/context/AuthContext'
import { useTyperoTheme } from '@/context/ThemeContext'
import { useSaveRevision } from '@/lib/controls'
import {
  buildProfileSnapshot,
  computeSummaryMetrics,
  filterSessions,
  type DateRangeKey,
  type ModeFilter,
} from '@/lib/profileStats'

const PROFILE_STORAGE_KEYS = [
  'typero.progress.v1',
  'typero.telemetry.v1',
  'typero.course.v1',
  'typero.race.history',
  'typero.garage.v1',
  'typero.profile.v1',
  'typero.stats.v1',
  'typero.username',
  'typero.moderation.v1',
  'typero.blocklist.v1',
]

const MODE_OPTIONS: { value: ModeFilter; label: string }[] = [
  { value: 'all', label: 'All Modes' },
  { value: 'type', label: 'Type' },
  { value: 'code', label: 'Code Practice' },
  { value: 'race', label: 'Race VS' },
  { value: 'learn', label: 'Learn' },
]

const DATE_OPTIONS: { value: DateRangeKey; label: string }[] = [
  { value: 'day', label: 'Last Day' },
  { value: 'week', label: 'Last Week' },
  { value: 'month', label: 'Last Month' },
  { value: 'quarter', label: 'Last 3 Months' },
  { value: 'all', label: 'All Time' },
]

export function ProfilePage({ ready }: { ready: boolean }) {
  const { theme } = useTyperoTheme()
  const { cloudResults, profile } = useAuth()
  const revision = useSaveRevision(PROFILE_STORAGE_KEYS)
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [dateRange, setDateRange] = useState<DateRangeKey>('all')

  const snapshot = useMemo(
    () =>
      buildProfileSnapshot(
        ready,
        cloudResults,
        profile
          ? {
              banned: profile.banned,
              banReason: profile.ban_reason ?? undefined,
              bannedAt: profile.banned_at ? Date.parse(profile.banned_at) : undefined,
              lbOptOut: profile.lb_opt_out,
              anticheatStrikes: profile.anticheat_strikes,
            }
          : undefined,
      ),
    [ready, revision, cloudResults, profile],
  )

  const filteredSessions = useMemo(
    () => filterSessions(snapshot.sessions, modeFilter, dateRange),
    [snapshot.sessions, modeFilter, dateRange],
  )

  const metrics = useMemo(
    () => computeSummaryMetrics(filteredSessions),
    [filteredSessions],
  )

  return (
    <div className="profile-page" aria-label="User profile and analytics dashboard">
      <ProfileHero snapshot={snapshot} />
      <ProfilePBs snapshot={snapshot} />
      <ProfileHeatmap snapshot={snapshot} />

      <section className="profile-filter-bar" aria-label="Analytics filters">
        <GlassTabs
          key={`mode-${theme}`}
          options={MODE_OPTIONS}
          value={modeFilter}
          size="md"
          aria-label="Filter by mode"
          highlightClassName="glass-lens-color"
          onValueChange={v => setModeFilter(v as ModeFilter)}
        />
        <GlassTabs
          key={`date-${theme}`}
          options={DATE_OPTIONS}
          value={dateRange}
          size="sm"
          aria-label="Filter by date range"
          highlightClassName="glass-lens-color"
          onValueChange={v => setDateRange(v as DateRangeKey)}
        />
      </section>

      <ProfileCharts sessionsNewestFirst={filteredSessions} />
      <ProfileMetricsAndHistory metrics={metrics} sessions={filteredSessions} username={snapshot.username} />
    </div>
  )
}
