import { useEffect, useState } from 'react'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { AmbientBackdrop, BentoPanel, PageTitle } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { readName, type Achievement, type Result, type Unit } from '@/lib/runtime'
import { useSaveRevision } from '@/lib/controls'
import { HandGestureLab } from './HandGestureLab'

const courseKey = 'typero.course.v1'
const courseKeys = [courseKey, 'typero.telemetry.v1']
type Progress = Record<string, { completed: number; best?: number; attempts?: (Result & {task: number})[] }>
type Lesson = { kind: 'course'; unit: Unit; achievement: number; task: number } | {kind: 'free'} | {kind: 'weak'; keys: string[]}
const completed = (progress: Progress, unit: Unit) => Math.min(unit.tasks.length, Math.max(0, progress[unit.id]?.completed || 0))

export function CourseHub({ ready }: {ready: boolean}) {
  const [tab, setTab] = useState(0)
  const [lesson, setLesson] = useState<Lesson | null>(() => new URLSearchParams(location.search).get('practice') === 'free' ? {kind:'free'} : null)
  const [feedback, setFeedback] = useState('')
  const [retry, setRetry] = useState(false)
  const [certificate, showCertificate] = useState<Achievement | null>(null)
  useSaveRevision(courseKeys)
  const curriculum = ready ? window.TyperoCurriculum : []
  const selected = curriculum[tab]
  const progress = window.TyperoProgress.read<Progress>(courseKey, {})
  const sequence = curriculum.flatMap(group => group.units)
  function unlocked(unit: Unit) {
    const previous = sequence[sequence.indexOf(unit) - 1]
    return !previous || completed(progress, previous) === previous.tasks.length
  }

  useEffect(() => {
    if (!ready || !lesson) return
    const practice = window.TyperoHandPractice
    let advance: ReturnType<typeof setTimeout> | undefined
    setFeedback('')
    setRetry(false)
    window.scrollTo(0, 0)
    practice.free(lesson.kind === 'free')
    if (lesson.kind === 'course') {
      const {unit, task} = lesson
      const mastery = task === unit.tasks.length - 1
      const gate = mastery ? 92 : 90
      practice.load(unit.tasks[task].text, result => {
        const saved = window.TyperoProgress.read<Progress>(courseKey, {})
        const old = saved[unit.id]
        const passed = result.accuracy >= gate
        saved[unit.id] = {
          completed: passed ? Math.max(old?.completed ?? 0, task + 1) : old?.completed ?? 0,
          best: Math.max(old?.best ?? 0, result.wpm),
          attempts: [{...result, time: Date.now(), task}, ...(old?.attempts ?? [])],
        }
        window.TyperoProgress.write(courseKey, saved)
        if (!passed) {
          setFeedback(`${Number(result.accuracy.toFixed(1))}% accuracy. Aim for at least ${gate}% to advance.`)
          setRetry(true)
          requestAnimationFrame(() => document.getElementById('course-retry')?.focus())
          return
        }
        window.TyperoProgress.record(result)
        setFeedback(mastery ? 'Unit complete · Mastery checkpoint passed.' : 'Task complete · Next task is ready.')
        advance = setTimeout(() => setLesson(mastery ? null : {...lesson, task: task + 1}), 950)
      })
    } else if (lesson.kind === 'weak') {
      const drill = Array.from({length: 12}, (_, i) => lesson.keys[i % lesson.keys.length].repeat(2)).join(' ')
      practice.load(drill, result => {
        window.TyperoProgress.record(result)
        setFeedback(`Complete · ${result.wpm} WPM · ${Math.round(result.accuracy)}% accuracy`)
      })
    }
    return () => { clearTimeout(advance); practice.pause() }
  }, [ready, lesson])

  const next = selected?.units.find(unit => unlocked(unit) && completed(progress, unit) < unit.tasks.length)
  const total = selected?.units.reduce((sum, unit) => sum + unit.tasks.length, 0) ?? 0
  const done = selected?.units.reduce((sum, unit) => sum + completed(progress, unit), 0) ?? 0
  const weak = window.TyperoAnalytics.weak(false).filter(key => /^[\x21-\x7e]$/.test(key)).slice(0, 4)
  const title = !lesson ? null : lesson.kind === 'free' ? 'Free Code Practice' : lesson.kind === 'weak' ? 'Your Problem Keys' :
    `Achievement ${lesson.achievement + 1} · Unit ${curriculum[lesson.achievement]?.units.indexOf(lesson.unit) + 1} · Task ${lesson.task + 1} of ${lesson.unit.tasks.length} · ${lesson.unit.tasks[lesson.task].label}`
  function launch(unit: Unit) {
    setLesson({kind: 'course', unit, achievement: tab, task: completed(progress, unit) % unit.tasks.length})
  }
  return <>
    <main id="course-hub" hidden={Boolean(lesson)}>
      <PageTitle title="Hand Gesture Course" description="Practice with live finger guidance on a full 3D keyboard." />
      {!selected ? <p role="status">Loading course…</p> : <>
        <div className="course-features">
          <BentoPanel className="course-resume">
            <AmbientBackdrop>
              <p className="section-label">{selected.title}</p>
              <h2>{next?.title || (done === total ? 'Achievement complete' : 'Continue the roadmap')}</h2>
              <p className="muted">{next ? `Task ${completed(progress, next) + 1} of ${next.tasks.length} · ${done} of ${total} complete` :
                done === total ? `All ${total} tasks complete.` : 'Complete the previous achievement to unlock these units.'}</p>
              <progress value={done} max={total} aria-label={selected.title + ' progress'} />
              {next && <GlassActionButton material="tinted" className="glass-primary" size="lg" onAction={() => launch(next)}>{done ? 'Resume lesson' : 'Start course'}</GlassActionButton>}
              {done === total && <GlassButton material="tinted" className="glass-primary" onClick={() => showCertificate(selected)}>Achievement certificate</GlassButton>}
            </AmbientBackdrop>
          </BentoPanel>
          <BentoPanel className="course-feature course-free">
            <h2>Free Code Practice</h2><p className="muted">Choose a language and practice at your own pace.</p>
            <GlassButton material="tinted" className="glass-neutral" onClick={() => setLesson({kind:'free'})}>Free Code Practice ↗</GlassButton>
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
          <GlassTabs options={curriculum.map((group, index) => ({value:String(index), label: group.title}))} value={String(tab)}
            size="lg" className="course-tabs" aria-label="Achievements" highlightClassName="glass-lens-color" onValueChange={value => setTab(Number(value))}/>
          <div className="course-units">{selected.units.map((unit, index) => {
            const finished = completed(progress, unit)
            const available = unlocked(unit)
            const attempts = progress[unit.id]?.attempts ?? []
            const average = (key: 'wpm'|'accuracy') => Math.round(attempts.reduce((sum, item) => sum + item[key], 0) / attempts.length)
            const label = !available ? 'Locked' : finished === unit.tasks.length ? 'Restart' : finished ? 'Resume' : 'Start'
            return <BentoPanel key={unit.id} className="course-card" data-locked={!available}>
              <div className="section-heading"><h3>Unit {index + 1} · {unit.title}</h3><GlassButton material="tinted" className="glass-neutral" size="sm"
                aria-label={`${label} unit ${index+1}, ${unit.title}`} disabled={!available} onClick={() => launch(unit)}>{label}</GlassButton></div>
              <div className="course-progress" role="img" aria-label={`${finished} of ${unit.tasks.length} tasks complete`}>
                {unit.tasks.map((_, n) => <i key={n} className={n < finished ? 'done' : ''} />)}
              </div>
              <p className="muted">{attempts.length ? `Avg ${average('wpm')} WPM · ${average('accuracy')}% accuracy · ${Math.round(attempts.reduce((sum, entry) => sum + entry.ms, 0) / 1000)}s practiced` :
                `${finished} of ${unit.tasks.length} tasks complete`}</p>
            </BentoPanel>
          })}</div>
        </section>
      </>}
    </main>
    <HandGestureLab title={title} free={lesson?.kind === 'free'} feedback={feedback} retry={retry && lesson ? () => setLesson({...lesson}) : null}
      back={() => { setLesson(null); window.scrollTo(0, 0) }} />
    <GlassModal title="Achievement certificate" open={Boolean(certificate)} setOpen={open => { if (!open) showCertificate(null) }}>
      {certificate && <div className="certificate"><h2>Typero Achievement Certificate</h2><p>@{readName()}</p><h3>{certificate.title}</h3>
        <p>Completed all units and mastery checkpoints.</p><GlassButton material="tinted" className="glass-neutral" onClick={() => window.print()}>Print or save as PDF</GlassButton></div>}
    </GlassModal>
  </>
}
