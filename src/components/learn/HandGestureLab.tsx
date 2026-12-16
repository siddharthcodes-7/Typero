import { useState } from 'react'
import { GlassBadge, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { OBSIDIAN_ACCENT, useTyperoTheme } from '@/context/ThemeContext'
import { click, useDomValue } from '@/lib/controls'
import type { Achievement, Unit } from '@/lib/runtime'
import type { UnitProgress } from '@/lib/courseProgress'
import { CourseTaskStrip } from './CourseAnalysis'

const languages = ['Python', 'JavaScript', 'C++', 'Java'].map(value => ({value, label: value}))

function LabControls({ free }: {free: boolean}) {
  const {theme} = useTyperoTheme()
  const material = useDomValue('#toggleStyle', 'data-style', 'skin')
  const glassLabel = useDomValue('#toggleStyle b:last-child', undefined, 'Glass')
  const zones = useDomValue('#toggleZones', 'aria-pressed', 'true') === 'true'
  const hands = useDomValue('#toggleHands', 'aria-pressed', 'true') === 'true'
  const next = useDomValue('#next', undefined, 'Next line →')
  const [wpm, accuracy] = useDomValue('#course-live', undefined, '0 WPM · 100%').match(/\d+/g) ?? [0, 100]
  const color = theme === 'dark' ? OBSIDIAN_ACCENT : '#545049'
  return <>
    <div className="lab-stats"><GlassCounterSpan value={wpm} /> WPM <span aria-hidden="true">·</span> <GlassCounterSpan value={accuracy} />% accuracy</div>
    <div className="lab-actions">
      <GlassTabs options={[{value: 'skin', label: 'Skin'}, {value: 'glass', label: glassLabel}]} aria-label="3D hand material" value={material}
        highlightClassName="glass-lens-color" onValueChange={value => { if (value !== material) click('#toggleStyle') }} />
      <Switch label="Zones" theme={theme} color={color} checked={zones} onChange={() => click('#toggleZones')} />
      <Switch label="Hands" theme={theme} color={color} checked={hands} onChange={() => click('#toggleHands')} />
      <GlassButton material="tinted" className="glass-neutral" onClick={() => click('#restart')}>Restart <kbd>Esc</kbd></GlassButton>
      {free && <GlassButton material="tinted" className="glass-neutral" onClick={() => click('#next')}>{next}</GlassButton>}
    </div>
  </>
}

function GlassCounterSpan({ value }: { value: string | number }) {
  return <span className="font-mono-tabular">{value}</span>
}

export interface ActiveCourseContext {
  curriculum: Achievement[]
  achievementIndex: number
  unit: Unit
  taskIndex: number
  progressFor: (unit: Unit) => UnitProgress
  onSkipTask: () => void
  onSkipUnit?: () => void
  onSelectTask: (achievementIndex: number, unit: Unit, taskIndex: number) => void
}

export function HandGestureLab({
  title,
  free,
  feedback,
  retry,
  back,
  course,
}: {
  title: string | null
  free: boolean
  feedback: string
  retry: (() => void) | null
  back: () => void
  course: ActiveCourseContext | null
}) {
  const currentLanguage = useDomValue('.languages', 'data-language', 'Python')
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [pickerAchievement, setPickerAchievement] = useState(0)
  const [pickerUnitId, setPickerUnitId] = useState<string>('')

  const selectedGroup = course?.curriculum[pickerAchievement] ?? course?.curriculum[0]
  const selectedUnit = selectedGroup?.units.find(u => u.id === pickerUnitId) ?? selectedGroup?.units[0]

  return (
    <main id="practice-view" hidden={!title} className="gesture-lab practice">
      <div className="lab-header">
        <div className="lab-header-nav">
          <GlassButton material="tinted" className="glass-neutral" size="sm" onClick={back}>
            ← Course roadmap
          </GlassButton>
          {course && (
            <>
              <GlassButton
                material="tinted"
                className="glass-neutral"
                size="sm"
                onClick={() => {
                  setPickerAchievement(course.achievementIndex)
                  setPickerUnitId(course.unit.id)
                  setSwitcherOpen(true)
                }}
              >
                {`Unit ${course.curriculum[course.achievementIndex]?.units.indexOf(course.unit) + 1} · Task ${course.taskIndex + 1}/${course.unit.tasks.length} ▾`}
              </GlassButton>
              <GlassButton
                material="tinted"
                className="glass-primary"
                size="sm"
                onClick={course.onSkipTask}
              >
                Skip Task →
              </GlassButton>
              <GlassButton material="tinted" className="glass-neutral" size="sm" onClick={course.onSkipUnit} disabled={!course.onSkipUnit}>
                Skip Unit ⏭
              </GlassButton>
            </>
          )}
        </div>
        <h1 id="course-task-heading">{title}</h1>
      </div>

      {feedback && <p role="status" id="course-feedback">{feedback}</p>}
      {retry && <GlassButton material="tinted" className="glass-primary" id="course-retry" onClick={retry}>Retry task</GlassButton>}

      <div hidden>
        <div className="languages" data-language="Python">{languages.map(({value}) => <button key={value} aria-pressed={value === 'Python'}>{value}</button>)}</div>
        <div id="course-live">0 WPM · 100%</div>
        <button id="toggleStyle" data-style="skin" aria-pressed="false"><span>Skin</span><b>Skin</b><b>Glass</b></button>
        <button id="toggleZones" aria-pressed="true">Zones <span>On</span></button>
        <button id="toggleHands" aria-pressed="true">Hands <span>On</span></button>
        <button id="restart">Restart</button><button id="next">Next line →</button>
      </div>

      {free && <GlassTabs className="lab-language" size="lg" aria-label="Practice language" options={languages} value={currentLanguage}
        highlightClassName="glass-lens-color" onValueChange={value => {
          Array.from(document.querySelectorAll<HTMLButtonElement>('.languages button')).find(button => button.textContent === value)?.click()
        }} />}

      <BentoPanel className="lesson-panel">
        <div
          id="lesson"
          tabIndex={0}
          role="region"
          aria-label="Typing lesson. Type the highlighted character. Escape restarts."
        />
        <div className="lesson-progress-track" aria-hidden="true">
          <div id="lesson-progress-fill" className="lesson-progress-fill" />
        </div>
      </BentoPanel>

      {course && <CourseTaskStrip current={course.taskIndex} progress={course.progressFor(course.unit)}
        onSelect={task => course.onSelectTask(course.achievementIndex, course.unit, task)} />}

      <div className="lab-toolbar">
        <div id="coach" role="status" aria-atomic="true">Loading code…</div>
        <LabControls free={free} />
      </div>

      <div className="board" aria-hidden="true"><div id="keyboard" /><div id="hands" className="hands-layer" /></div>

      {course && (
        <GlassModal title="Jump to unit or task" open={switcherOpen} setOpen={setSwitcherOpen} wide>
          <div className="lab-switcher">
            <div className="lab-switcher-tabs" role="tablist" aria-label="Course achievement">
              {course.curriculum.map((group, idx) => (
                <button
                  key={group.title}
                  type="button"
                  role="tab"
                  aria-selected={pickerAchievement === idx}
                  className={`learn-filter-pill${pickerAchievement === idx ? ' is-selected' : ''}`}
                  onClick={() => {
                    setPickerAchievement(idx)
                    const first = group.units[0]
                    if (first) setPickerUnitId(first.id)
                  }}
                >
                  {group.title}
                </button>
              ))}
            </div>

            <div className="lab-switcher-grid">
              <div className="lab-switcher-units" role="listbox" aria-label="Units">
                {selectedGroup?.units.map((u, uIdx) => {
                  const doneCount = course.progressFor(u).completed
                  const isCurrent = selectedUnit?.id === u.id
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      className={`lab-switcher-unit${isCurrent ? ' is-selected' : ''}`}
                      onClick={() => setPickerUnitId(u.id)}
                    >
                      <span className="lab-switcher-unit-title">
                        <strong>Unit {uIdx + 1}</strong> · {u.title}
                      </span>
                      <GlassBadge className="course-status-mini" speed={0}>
                        {`${doneCount}/${u.tasks.length}`}
                      </GlassBadge>
                    </button>
                  )
                })}
              </div>

              {selectedUnit && (
                <div className="lab-switcher-tasks">
                  <div className="lab-switcher-tasks-head">
                    <h3>{selectedUnit.title}</h3>
                    <GlassButton
                      material="tinted"
                      className="glass-primary"
                      size="sm"
                      onClick={() => {
                        course.onSelectTask(pickerAchievement, selectedUnit, 0)
                        setSwitcherOpen(false)
                      }}
                    >
                      Start Unit
                    </GlassButton>
                  </div>
                  <div className="lab-switcher-task-list">
                    {selectedUnit.tasks.map((t, tIdx) => {
                      const active = course.unit.id === selectedUnit.id && course.taskIndex === tIdx
                      const finished = course.progressFor(selectedUnit).tasks[tIdx].complete
                      return (
                        <button
                          key={tIdx}
                          type="button"
                          className={`lab-switcher-task${active ? ' is-current' : ''}${finished ? ' is-done' : ''}`}
                          onClick={() => {
                            course.onSelectTask(pickerAchievement, selectedUnit, tIdx)
                            setSwitcherOpen(false)
                          }}
                        >
                          <span className="font-mono-tabular">#{tIdx + 1}</span>
                          <span>{t.label}</span>
                          {finished && <small>Done</small>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </GlassModal>
      )}
    </main>
  )
}
