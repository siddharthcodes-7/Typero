import { isPlausibleScore, readModerationState, signStorageKey, verifyStorageRaw } from '@/lib/antiCheat'
import type { Result, Unit } from '@/lib/runtime'

export const courseKey = 'typero.course.v1'
export type Stars = 1 | 2 | 3
export type TaskResult = Result & { task: number; stars: Stars }
type SavedAttempt = Result & { task: number; stars?: Stars }
type SavedUnit = {
  completed: number
  best?: number
  attempts?: SavedAttempt[]
  legacyCompleted?: number
}
export type CourseProgress = Record<string, SavedUnit>

export function starsFor(accuracy: number): Stars {
  return accuracy >= 96 ? 3 : accuracy >= 88 ? 2 : 1
}

function legacyCount(saved: SavedUnit | undefined, taskCount: number) {
  const count = saved?.legacyCompleted ?? (saved?.attempts?.length ? 0 : saved?.completed)
  return typeof count === 'number' && Number.isFinite(count) ? Math.min(taskCount, Math.max(0, Math.floor(count))) : 0
}

export function summarizeUnit(unit: Unit, saved?: SavedUnit) {
  const legacyCompleted = legacyCount(saved, unit.tasks.length)
  const tasks = unit.tasks.map((_, index) => ({ complete: index < legacyCompleted, best: null as TaskResult | null }))
  let totalTime = 0
  for (const attempt of Array.isArray(saved?.attempts) ? saved.attempts : []) {
    if (!attempt || !Number.isInteger(attempt.task) || !tasks[attempt.task] ||
        !isPlausibleScore(attempt.wpm, attempt.rawWpm, attempt.accuracy) || !Number.isFinite(attempt.ms)) continue
    const task = tasks[attempt.task]
    const best = task.best
    task.complete = true
    totalTime += attempt.ms
    if (!best || attempt.accuracy > best.accuracy ||
        (attempt.accuracy === best.accuracy && attempt.wpm > best.wpm)) {
      task.best = { ...attempt, stars: starsFor(attempt.accuracy) }
    }
  }
  const scored = tasks.flatMap(task => task.best ? [task.best] : [])
  return {
    tasks,
    completed: tasks.filter(task => task.complete).length,
    stars: scored.reduce((sum, task) => sum + task.stars, 0),
    averageWpm: scored.length ? scored.reduce((sum, task) => sum + task.wpm, 0) / scored.length : 0,
    averageAccuracy: scored.length ? scored.reduce((sum, task) => sum + task.accuracy, 0) / scored.length : 0,
    totalTime,
  }
}

export type UnitProgress = ReturnType<typeof summarizeUnit>

export function recordCourseTask(unit: Unit, task: number, result: Result) {
  const save = () => saveCourseAttempt(unit, task, result)
  return navigator.locks ? navigator.locks.request(courseKey, save).catch(save) : Promise.resolve(save())
}

function saveCourseAttempt(unit: Unit, task: number, result: Result) {
  if (result.invalidated || readModerationState().banned || !isPlausibleScore(result.wpm, result.rawWpm, result.accuracy)) {
    const attempt = { ...result, time: Date.now(), task, stars: starsFor(result.accuracy) }
    return { attempt, improved: false }
  }
  const store = window.TyperoProgress
  let saved = store.read<CourseProgress>(courseKey, {})
  try {
    const raw = localStorage.getItem(courseKey)
    if (raw && !verifyStorageRaw(courseKey, raw)) saved = {}
  } catch {}
  const previous = saved[unit.id]
  const history = Array.isArray(previous?.attempts) ? previous.attempts : []
  const retries = history.filter(attempt => attempt?.task === task)
  const improved = retries.length > 0 && (
    retries.every(attempt => result.wpm > attempt.wpm) ||
    retries.every(attempt => result.accuracy > attempt.accuracy)
  )
  const attempt = { ...result, time: Date.now(), task, stars: starsFor(result.accuracy) }
  const next: SavedUnit = {
    completed: 0,
    legacyCompleted: legacyCount(previous, unit.tasks.length),
    best: Math.max(previous?.best ?? 0, result.wpm),
    attempts: [attempt, ...history.filter(item => item?.id !== result.id)],
  }
  next.completed = summarizeUnit(unit, next).completed
  const nextCourse = { ...saved, [unit.id]: next }
  store.write(courseKey, nextCourse)
  signStorageKey(courseKey, nextCourse)
  return { attempt, improved }
}
