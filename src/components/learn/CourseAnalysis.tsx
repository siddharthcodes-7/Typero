import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import type { TaskResult, UnitProgress } from '@/lib/courseProgress'

export type Analysis = { kind: 'task'; attempt: TaskResult; improved: boolean } | { kind: 'unit' }

function CourseStars({ earned, animate = false }: { earned: number; animate?: boolean }) {
  return <span className="course-stars" aria-hidden="true">
    {[1, 2, 3].map((star, index) => <span key={star} data-earned={star <= earned}
      data-pop={animate && star <= earned ? '' : undefined} style={{ animationDelay: `${index * 120}ms` }}>
      {star <= earned ? '★' : '☆'}
    </span>)}
  </span>
}

export function CourseTaskStrip({ progress, current, onSelect, summary = false }: {
  progress: UnitProgress; current?: number; onSelect: (task: number) => void; summary?: boolean
}) {
  const strip = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (strip.current && active.current) {
      strip.current.scrollLeft = active.current.offsetLeft - (strip.current.clientWidth - active.current.offsetWidth) / 2
    }
  }, [current])

  return <div ref={strip} className="course-task-strip" role="group"
    aria-label={summary ? 'Task breakdown' : 'Unit task progress'}>
    {progress.tasks.map((task, index) => {
      const stars = task.best?.stars ?? 0
      const status = task.best ? `${stars} of 3 stars` : task.complete ? 'Previously completed' : 'Incomplete'
      return <button key={index} type="button" ref={current === index ? active : null} className="course-task-pill"
        aria-current={current === index ? 'step' : undefined} aria-label={`Task ${index + 1}, ${status}`}
        onClick={() => onSelect(index)}>
        <CourseStars earned={stars} />
        <span>{index + 1}</span>
      </button>
    })}
  </div>
}

const encouragement = {
  3: ['Sweet! Keep it up!', "You've earned all 3 stars!"],
  2: ['Nice work!', '1 more star to go — redo for 96%+ accuracy.'],
  1: ['Good start!', '2 more stars to go — redo to earn them all.'],
}
const confettiColors = ['#fa243c', '#ff375f', '#facc15', '#30d158', '#38bdf8']

function Confetti() {
  return <div className="course-confetti" aria-hidden="true">
    {Array.from({ length: 15 }, (_, index) => <i key={index} style={{
      '--x': `${(index - 7) * 23}px`,
      '--y': `${49 + index % 5 * 19}px`,
      '--spin': `${index % 2 ? 135 : -165}deg`,
      backgroundColor: confettiColors[index % confettiColors.length],
      animationDelay: `${index % 4 * 30}ms`,
    } as CSSProperties} />)}
  </div>
}

function duration(ms: number) {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function CourseAnalysis({ analysis, progress, unitName, hasNextUnit, onContinue, onSelectTask, onRoadmap }: {
  analysis: Analysis; progress: UnitProgress; unitName: string; hasNextUnit: boolean
  onContinue: () => void; onSelectTask: (task: number) => void; onRoadmap: () => void
}) {
  const primaryId = useId()
  const task = analysis.kind === 'task' ? analysis.attempt : null
  const accuracy = task ? Math.floor(task.accuracy * 10) / 10 : Math.round(progress.averageAccuracy)
  const complete = progress.completed === progress.tasks.length
  const title = task ? 'Task Complete Analysis' : complete ? 'Unit Complete Analysis' : 'Unit Analysis'
  const [headline, description] = task ? encouragement[task.stars] : [
    'Way to go!',
    complete ? `You finished ${unitName}.` : `${unitName} · ${progress.completed} of ${progress.tasks.length} tasks complete.`,
  ]

  return <GlassDialog open onOpenChange={open => { if (!open) onRoadmap() }}>
    <GlassDialogContent data-typero-overlay="" className={`typero-modal course-analysis${task ? '' : ' typero-modal-wide'}`}
      initialFocus={() => document.getElementById(primaryId)} finalFocus="none"
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (event.repeat) event.preventDefault()
        else if (!(event.target instanceof Element && event.target.closest('button, a, input'))) {
          event.preventDefault()
          onContinue()
        }
      }}>
      <div className="course-analysis-body">
        {!task && <Confetti />}
        <header>
          <GlassDialogTitle>{title}</GlassDialogTitle>
          {task && <div className="course-analysis-stars" role="img" aria-label={`${task.stars} of 3 stars`}>
            <CourseStars earned={task.stars} animate />
          </div>}
          <h3>{headline}</h3>
          <GlassDialogDescription>{description}</GlassDialogDescription>
          {analysis.kind === 'task' && analysis.improved && <span className="course-improvement">New task best</span>}
        </header>
        <dl className="course-analysis-metrics">
          <div><dt>{task ? 'Speed' : 'Avg Speed'}</dt><dd>{Math.round(task?.wpm ?? progress.averageWpm)} <small>WPM</small></dd></div>
          <div><dt>{task ? 'Accuracy' : 'Avg Accuracy'}</dt><dd>{accuracy}%</dd></div>
          <div><dt>{task ? 'Time' : 'Total Time'}</dt><dd>{duration(task?.ms ?? progress.totalTime)}</dd></div>
        </dl>
        {!task && <section className="course-analysis-breakdown">
          <p>{progress.stars} / {progress.tasks.length * 3} stars earned</p>
          <CourseTaskStrip progress={progress} onSelect={onSelectTask} summary />
        </section>}
        <div className="course-analysis-actions">
          {task ? <GlassButton material="tinted" className="glass-neutral" onClick={() => onSelectTask(task.task)}>Redo</GlassButton> :
            hasNextUnit && <GlassButton material="tinted" className="glass-neutral" onClick={onRoadmap}>« Back to Roadmap</GlassButton>}
          <GlassActionButton id={primaryId} material="tinted" className="glass-primary course-analysis-primary"
            onAction={onContinue} aria-keyshortcuts="Enter">
            {task ? 'Continue' : hasNextUnit ? 'Next Unit' : 'Back to Roadmap'}
          </GlassActionButton>
        </div>
        <p className="course-analysis-shortcut">Press <kbd>Enter</kbd> to {task || hasNextUnit ? 'continue' : 'return to the roadmap'}</p>
      </div>
    </GlassDialogContent>
  </GlassDialog>
}
