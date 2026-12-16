import { useEffect, useMemo, useState } from 'react'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { AmbientBackdrop, BentoPanel, PageTitle } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { readName, type Achievement, type Unit } from '@/lib/runtime'
import { useSaveRevision } from '@/lib/controls'
import { courseKey, recordCourseTask, summarizeUnit, type CourseProgress } from '@/lib/courseProgress'
import {
  KEY_ROW_OPTIONS,
  LEARN_KEYS,
  buildFocusedKeyDrill,
  findUnitsForKey,
  type KeyRowGroup,
  type LearnKeyDef,
} from '@/lib/learnKeys'
import { HandGestureLab, type ActiveCourseContext } from './HandGestureLab'
import { CourseAnalysis, type Analysis } from './CourseAnalysis'

const courseKeys = [courseKey, 'typero.telemetry.v1']
type Lesson =
  | { kind: 'course'; unit: Unit; achievement: number; task: number }
  | { kind: 'free' }
  | { kind: 'weak'; keys: string[] }
  | { kind: 'key'; label: string; text: string }

export function CourseHub({ ready }: {ready: boolean}) {
  const [tab, setTab] = useState(0)
  const [lesson, setLesson] = useState<Lesson | null>(() =>
    new URLSearchParams(location.search).get('practice') === 'free' ? {kind: 'free'} : null,
  )
  const [feedback, setFeedback] = useState('')
  const [retry, setRetry] = useState(false)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [certificate, showCertificate] = useState<Achievement | null>(null)
  const [keyGroup, setKeyGroup] = useState<KeyRowGroup>('all')
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null)

  const revision = useSaveRevision(courseKeys)
  const curriculum = ready ? window.TyperoCurriculum : []
  const selected = curriculum[tab]
  const progress = useMemo(() => window.TyperoProgress.read<CourseProgress>(courseKey, {}), [revision])
  const unitProgress = useMemo(() => new Map(curriculum.flatMap(group => group.units.map(unit =>
    [unit.id, summarizeUnit(unit, progress[unit.id])] as const))), [curriculum, progress])
  const progressFor = (unit: Unit) => unitProgress.get(unit.id)!

  const selectedKeyDef: LearnKeyDef | null = useMemo(
    () => LEARN_KEYS.find(entry => entry.id === selectedKeyId) ?? null,
    [selectedKeyId],
  )

  const keyMatches = useMemo(
    () => (selectedKeyDef ? findUnitsForKey(curriculum, selectedKeyDef) : []),
    [curriculum, selectedKeyDef],
  )

  const highlightedUnitIds = useMemo(
    () => new Set(keyMatches.map(match => match.unit.id)),
    [keyMatches],
  )

  const visibleKeys = useMemo(
    () => (keyGroup === 'all' ? LEARN_KEYS : LEARN_KEYS.filter(k => k.group === keyGroup)),
    [keyGroup],
  )

  useEffect(() => {
    if (!ready || !lesson) return
    const practice = window.TyperoHandPractice
    let activeLesson = true
    setFeedback('')
    setRetry(false)
    window.scrollTo(0, 0)
    practice.free(lesson.kind === 'free')

    if (lesson.kind === 'course') {
      const {unit, task} = lesson
      practice.load(unit.tasks[task].text, async result => {
        const saved = await recordCourseTask(unit, task, result)
        window.TyperoProgress.record(result)
        if (activeLesson) setAnalysis({kind: 'task', ...saved})
      })
    } else if (lesson.kind === 'weak') {
      const drill = Array.from({length: 12}, (_, i) => lesson.keys[i % lesson.keys.length].repeat(2)).join(' ')
      practice.load(drill, result => {
        window.TyperoProgress.record(result)
        setFeedback(`Complete · ${result.wpm} WPM · ${Math.round(result.accuracy)}% accuracy`)
      })
    } else if (lesson.kind === 'key') {
      practice.load(lesson.text, result => {
        window.TyperoProgress.record(result)
        setFeedback(`Drill complete · ${result.wpm} WPM · ${Math.round(result.accuracy)}% accuracy`)
        setRetry(true)
      })
    }

    return () => { activeLesson = false; practice.pause() }
  }, [ready, lesson])

  const next = selected?.units.find(unit => progressFor(unit).completed < unit.tasks.length)
  const total = selected?.units.reduce((sum, unit) => sum + unit.tasks.length, 0) ?? 0
  const done = selected?.units.reduce((sum, unit) => sum + progressFor(unit).completed, 0) ?? 0
  const weak = window.TyperoAnalytics.weak(false).filter(key => /^[\x21-\x7e]$/.test(key)).slice(0, 4)
  const active = lesson?.kind === 'course' ? lesson : null
  const activeUnits = active ? curriculum[active.achievement]?.units : undefined
  const unitIndex = active && activeUnits ? activeUnits.indexOf(active.unit) : -1
  const nextAchievement = active && activeUnits && unitIndex + 1 < activeUnits.length
    ? active.achievement : (active?.achievement ?? -1) + 1
  const nextUnit = active && (nextAchievement === active.achievement
    ? activeUnits?.[unitIndex + 1] : curriculum[nextAchievement]?.units[0])

  const title = !lesson
    ? null
    : lesson.kind === 'free'
      ? 'Free Code Practice'
      : lesson.kind === 'weak'
        ? 'Your Problem Keys'
        : lesson.kind === 'key'
          ? lesson.label
          : `Achievement ${lesson.achievement + 1} · Unit ${unitIndex + 1} · Task ${lesson.task + 1} of ${lesson.unit.tasks.length} · ${lesson.unit.tasks[lesson.task].label}`

  function selectTask(achievement: number, unit: Unit, task: number) {
    setAnalysis(null)
    setTab(achievement)
    setLesson({kind: 'course', achievement, unit, task})
  }

  function launch(unit: Unit, achievement = tab) {
    selectTask(achievement, unit, Math.max(0, progressFor(unit).tasks.findIndex(task => !task.complete)))
  }

  function backToRoadmap() {
    setAnalysis(null)
    setLesson(null)
    const url = new URL(location.href)
    url.pathname = '/learn'
    url.searchParams.delete('practice')
    if (url.href !== location.href) history.replaceState(history.state, '', url)
    window.scrollTo(0, 0)
    if (active) requestAnimationFrame(() => document.getElementById(`course-unit-${active.unit.id}`)?.focus({preventScroll: true}))
  }

  function goToNextUnit() {
    if (nextUnit) selectTask(nextAchievement, nextUnit, 0)
    else backToRoadmap()
  }

  function skipActiveTask() {
    if (!active) return
    if (active.task + 1 < active.unit.tasks.length) selectTask(active.achievement, active.unit, active.task + 1)
    else goToNextUnit()
  }

  function continueAnalysis() {
    if (!active) return
    if (analysis?.kind === 'unit') goToNextUnit()
    else if (active.task === active.unit.tasks.length - 1 || progressFor(active.unit).completed === active.unit.tasks.length) {
      setAnalysis({kind: 'unit'})
    } else skipActiveTask()
  }

  function handleSelectKey(keyDef: LearnKeyDef) {
    if (selectedKeyId === keyDef.id) {
      setSelectedKeyId(null)
      return
    }
    setSelectedKeyId(keyDef.id)
    const matches = findUnitsForKey(curriculum, keyDef)
    if (matches.length > 0 && !matches.some(m => m.achievementIndex === tab)) {
      setTab(matches[0].achievementIndex)
    }
  }

  function startFocusedKeyDrill(keyDef: LearnKeyDef) {
    const matches = findUnitsForKey(curriculum, keyDef)
    const text = buildFocusedKeyDrill(keyDef, matches[0])
    setLesson({kind: 'key', label: `Focused Key Drill · ${keyDef.label}`, text})
  }

  const courseContext: ActiveCourseContext | null =
    active
      ? {
          curriculum,
          achievementIndex: active.achievement,
          unit: active.unit,
          taskIndex: active.task,
          progressFor,
          onSkipTask: skipActiveTask,
          onSkipUnit: nextUnit ? goToNextUnit : undefined,
          onSelectTask: selectTask,
        }
      : null

  return <>
    <main id="course-hub" hidden={Boolean(lesson)}>
      <PageTitle title="Hand Gesture Course" description="Practice with live finger guidance on a full 3D keyboard — open access to every unit and key." />
      {!selected ? <p role="status">Loading course…</p> : <>
        <div className="course-features">
          <BentoPanel className="course-resume">
            <AmbientBackdrop>
              <p className="section-label">{selected.title}</p>
              <h2>{next?.title || (done === total ? 'Achievement complete' : 'Ready to practice')}</h2>
              <p className="muted">{next ? `Task ${progressFor(next).tasks.findIndex(task => !task.complete) + 1} of ${next.tasks.length} · ${done} of ${total} complete` :
                `All ${total} tasks complete.`}</p>
              <progress value={done} max={total} aria-label={selected.title + ' progress'} />
              {next && <GlassActionButton material="tinted" className="glass-primary" size="lg" onAction={() => launch(next)}>{done ? 'Resume lesson' : 'Start course'}</GlassActionButton>}
              {done === total && <GlassButton material="tinted" className="glass-primary" onClick={() => showCertificate(selected)}>Achievement certificate</GlassButton>}
            </AmbientBackdrop>
          </BentoPanel>
          <BentoPanel className="course-feature">
            <h2>Your Problem Keys</h2>
            {weak.length ? <div className="weak-keycaps">{weak.map(key => <kbd key={key}>{key.toUpperCase()}</kbd>)}</div> : <p className="muted">Complete a test to see which keys need practice.</p>}
            <GlassButton material="tinted" className="glass-neutral" onClick={() => {
              if (weak.length) setLesson({kind:'weak', keys: weak})
              else location.href = '/practice?mode=weak-keys'
            }}>Practice problem keys</GlassButton>
          </BentoPanel>
        </div>

        <section className="course-roadmap">
          <div className="section-heading"><h2>Lesson roadmap</h2><span className="muted">{done} / {total} tasks</span></div>

          <BentoPanel className="learn-key-jump" aria-label="Jump to a key">
            <div className="learn-key-jump-head">
              <div>
                <h3>Jump to a key</h3>
                <p className="muted">Select any key to highlight its unit or start a focused drill immediately.</p>
              </div>
              <div className="learn-key-filters" role="tablist" aria-label="Keyboard rows">
                {KEY_ROW_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={keyGroup === opt.value}
                    className={`learn-filter-pill${keyGroup === opt.value ? ' is-selected' : ''}`}
                    onClick={() => setKeyGroup(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="learn-key-pills" role="group" aria-label="Clickable keyboard keys">
              {visibleKeys.map(keyDef => {
                const active = selectedKeyId === keyDef.id
                return (
                  <button
                    key={keyDef.id}
                    type="button"
                    className={`learn-key-pill${active ? ' is-selected' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleSelectKey(keyDef)}
                  >
                    {keyDef.label}
                  </button>
                )
              })}
            </div>

            {selectedKeyDef && (
              <div className="learn-key-preview">
                <div className="learn-key-preview-info">
                  <strong>Key {selectedKeyDef.label}</strong>
                  <span className="muted">
                    {keyMatches.length > 0
                      ? `${selectedKeyDef.hint} · Found in ${keyMatches.length} unit${keyMatches.length > 1 ? 's' : ''} (${curriculum[keyMatches[0].achievementIndex]?.units[keyMatches[0].unitIndex]?.title})`
                      : `${selectedKeyDef.hint} · Dedicated focused drill ready`}
                  </span>
                </div>
                <div className="learn-key-preview-actions">
                  {keyMatches.length > 0 && (
                    <GlassButton
                      material="tinted"
                      className="glass-primary"
                      size="sm"
                      onClick={() => launch(keyMatches[0].unit, keyMatches[0].achievementIndex)}
                    >
                      Start {keyMatches[0].unit.title}
                    </GlassButton>
                  )}
                  <GlassButton
                    material="tinted"
                    className={keyMatches.length > 0 ? 'glass-neutral' : 'glass-primary'}
                    size="sm"
                    onClick={() => startFocusedKeyDrill(selectedKeyDef)}
                  >
                    Practice {selectedKeyDef.label} drill →
                  </GlassButton>
                  <button
                    type="button"
                    className="learn-clear-key"
                    onClick={() => setSelectedKeyId(null)}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </BentoPanel>

          <GlassTabs options={curriculum.map((group, index) => ({value:String(index), label: group.title}))} value={String(tab)}
            size="lg" className="course-tabs" aria-label="Achievements" highlightClassName="glass-lens-color" onValueChange={value => setTab(Number(value))}/>

          <div className="course-units">{selected.units.map((unit, index) => {
            const summary = progressFor(unit)
            const finished = summary.completed
            const status = finished === unit.tasks.length ? 'completed' : finished > 0 ? 'in-progress' : 'not-started'
            const statusText = status === 'completed' ? 'Completed' : status === 'in-progress' ? 'In Progress' : 'Not Started'
            const label = status === 'completed' ? 'Review' : status === 'in-progress' ? 'Continue' : 'Start'
            const highlighted = highlightedUnitIds.has(unit.id)

            return <BentoPanel
              key={unit.id}
              className={`course-card${highlighted ? ' is-key-match' : ''}`}
              data-status={status}
            >
              <div className="section-heading">
                <div className="course-card-head">
                  <h3>Unit {index + 1} · {unit.title}</h3>
                  <span className="course-status-pill" data-status={status}>{statusText}</span>
                </div>
                <GlassButton id={`course-unit-${unit.id}`} material="tinted" className="glass-neutral" size="sm"
                  aria-label={`${label} unit ${index+1}, ${unit.title}`} onClick={() => launch(unit, tab)}>{label}</GlassButton>
              </div>
              <div className="course-progress" role="img" aria-label={`${finished} of ${unit.tasks.length} tasks complete`}>
                {summary.tasks.map((task, n) => <i key={n} className={task.complete ? 'done' : ''} />)}
              </div>
              <p className="muted">{finished} of {unit.tasks.length} tasks complete · {summary.stars} / {unit.tasks.length * 3} stars</p>
            </BentoPanel>
          })}</div>
        </section>
      </>}
    </main>

    <HandGestureLab
      title={title}
      free={lesson?.kind === 'free'}
      feedback={feedback}
      retry={retry && lesson ? () => setLesson({...lesson}) : null}
      back={backToRoadmap}
      course={courseContext}
    />

    {analysis && active && <CourseAnalysis key={analysis.kind} analysis={analysis} progress={progressFor(active.unit)}
      unitName={`Unit ${unitIndex + 1} · ${active.unit.title}`} hasNextUnit={Boolean(nextUnit)}
      onSelectTask={task => selectTask(active.achievement, active.unit, task)} onContinue={continueAnalysis}
      onRoadmap={backToRoadmap} />}

    <GlassModal title="Achievement certificate" open={Boolean(certificate)} setOpen={open => { if (!open) showCertificate(null) }}>
      {certificate && <div className="certificate"><h2>Typero Achievement Certificate</h2><p>@{readName()}</p><h3>{certificate.title}</h3>
        <p>Completed all units and mastery checkpoints.</p><GlassButton material="tinted" className="glass-neutral" onClick={() => window.print()}>Print or save as PDF</GlassButton></div>}
    </GlassModal>
  </>
}
