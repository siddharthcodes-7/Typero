import { useState } from 'react'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { useTyperoTheme } from '@/context/ThemeContext'
import type { ProfileSnapshot } from '@/lib/profileStats'

type PbTab = 'type' | 'code' | 'race' | 'learn'

const PB_TABS: { value: PbTab; label: string }[] = [
  { value: 'type', label: 'Type' },
  { value: 'code', label: 'Code Practice' },
  { value: 'race', label: 'Race VS' },
  { value: 'learn', label: 'Learn Course' },
]

export function ProfilePBs({ snapshot }: { snapshot: ProfileSnapshot }) {
  const { theme } = useTyperoTheme()
  const [tab, setTab] = useState<PbTab>('type')

  const carColor = snapshot.raceStats.equippedCar?.color ?? '#facc15'
  const carName = snapshot.raceStats.equippedCar?.label ?? 'Classic Yellow'

  return (
    <section className="profile-pbs" aria-label="Personal bests showcase">
      <div className="profile-section-head">
        <h2>Personal Bests</h2>
        <GlassTabs
          key={theme}
          options={PB_TABS}
          value={tab}
          size="md"
          aria-label="Personal best category"
          highlightClassName="glass-lens-color"
          onValueChange={v => setTab(v as PbTab)}
        />
      </div>

      {tab === 'type' && (
        <div className="profile-type-pbs">
          <BentoPanel className="profile-pb-card">
            <h3>Time PBs</h3>
            <div className="profile-pb-slots font-mono-tabular">
              {snapshot.typeTimePbs.map(slot => (
                <div key={slot.bucket} className="profile-pb-slot">
                  <span className="profile-pb-bucket">{slot.bucket}s</span>
                  <strong className={slot.bestWpm !== null ? 'is-populated' : ''}>
                    {slot.bestWpm !== null ? slot.bestWpm : '—'}
                  </strong>
                  <small>{slot.accuracy !== null ? `${slot.accuracy}%` : '—'}</small>
                </div>
              ))}
            </div>
          </BentoPanel>

          <BentoPanel className="profile-pb-card">
            <h3>Words PBs</h3>
            <div className="profile-pb-slots font-mono-tabular">
              {snapshot.typeWordsPbs.map(slot => (
                <div key={slot.bucket} className="profile-pb-slot">
                  <span className="profile-pb-bucket">{slot.bucket} words</span>
                  <strong className={slot.bestWpm !== null ? 'is-populated' : ''}>
                    {slot.bestWpm !== null ? slot.bestWpm : '—'}
                  </strong>
                  <small>{slot.accuracy !== null ? `${slot.accuracy}%` : '—'}</small>
                </div>
              ))}
            </div>
          </BentoPanel>
        </div>
      )}

      {tab === 'code' && (
        <div className="profile-code-grid">
          {snapshot.codePbs.map(item => (
            <BentoPanel key={item.lang} className="profile-code-card">
              <span className="profile-pb-bucket">{item.lang}</span>
              <strong className="font-mono-tabular">{item.bestWpm !== null ? `${item.bestWpm}` : '—'}</strong>
              <span className="muted font-mono-tabular">
                {item.bestWpm !== null ? `${item.accuracy}% acc · ${item.runs} ${item.runs === 1 ? 'run' : 'runs'}` : 'No runs yet'}
              </span>
            </BentoPanel>
          ))}
        </div>
      )}

      {tab === 'race' && (
        <div className="profile-race-grid">
          <BentoPanel className="profile-pb-card">
            <h3>Race VS Record</h3>
            <dl className="profile-race-metrics font-mono-tabular">
              <div>
                <dt>Races Played</dt>
                <dd>{snapshot.raceStats.played}</dd>
              </div>
              <div>
                <dt>1st Place Wins</dt>
                <dd>{snapshot.raceStats.wins}</dd>
              </div>
              <div>
                <dt>Win Rate</dt>
                <dd>{snapshot.raceStats.winRate !== null ? `${snapshot.raceStats.winRate}%` : '—'}</dd>
              </div>
              <div>
                <dt>Best Race WPM</dt>
                <dd>{snapshot.raceStats.bestWpm !== null ? snapshot.raceStats.bestWpm : '—'}</dd>
              </div>
              <div>
                <dt>Avg Race WPM</dt>
                <dd>{snapshot.raceStats.avgWpm !== null ? snapshot.raceStats.avgWpm : '—'}</dd>
              </div>
            </dl>
          </BentoPanel>

          <BentoPanel className="profile-garage-spotlight">
            <div className="profile-spotlight-copy">
              <span className="section-label">Equipped Supercar</span>
              <h3>{carName}</h3>
              <p className="muted">
                {snapshot.raceStats.equippedCar?.rule ?? 'Ready to roll on Race VS tracks.'}
              </p>
              <GlassButton
                material="tinted"
                className="glass-neutral"
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent('typero:garage'))}
              >
                Open Garage →
              </GlassButton>
            </div>
            <div
              className="profile-supercar-preview"
              style={{ color: carColor }}
              aria-label={`${carName} supercar preview`}
              dangerouslySetInnerHTML={{ __html: window.TyperoSupercar || '' }}
            />
          </BentoPanel>
        </div>
      )}

      {tab === 'learn' && (
        <div className="profile-learn-grid">
          <BentoPanel className="profile-pb-card">
            <h3>Course Mastery</h3>
            <dl className="profile-race-metrics font-mono-tabular">
              <div>
                <dt>Tasks Completed</dt>
                <dd>
                  {snapshot.learnStats.completedTasks} / {snapshot.learnStats.totalTasks}
                </dd>
              </div>
              <div>
                <dt>Total Stars Earned</dt>
                <dd>
                  ★ {snapshot.learnStats.starsEarned} / {snapshot.learnStats.maxStars}
                </dd>
              </div>
              <div>
                <dt>Units Completed</dt>
                <dd>
                  {snapshot.learnStats.unitsCompleted} / {snapshot.learnStats.totalUnits}
                </dd>
              </div>
              <div>
                <dt>Avg Course Accuracy</dt>
                <dd>{snapshot.learnStats.avgAccuracy !== null ? `${snapshot.learnStats.avgAccuracy}%` : '—'}</dd>
              </div>
            </dl>
          </BentoPanel>

          <BentoPanel className="profile-pb-card profile-weak-panel">
            <h3>Problem Keys</h3>
            {snapshot.learnStats.weakKeys.length > 0 ? (
              <div className="weak-keycaps">
                {snapshot.learnStats.weakKeys.map(key => (
                  <kbd key={key}>{key.toUpperCase()}</kbd>
                ))}
              </div>
            ) : (
              <p className="muted">No problem keys identified yet. Complete tests to track missed keys.</p>
            )}
            <a className="profile-inline-cta" href="/practice?mode=weak-keys">
              Practice Problem Keys →
            </a>
          </BentoPanel>
        </div>
      )}
    </section>
  )
}
