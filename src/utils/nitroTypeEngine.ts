export interface WpmZone {
  min: number
  max: number
  label: string
}

export interface NitroBot {
  id: string
  name: string
  targetWpm: number // locked inside the player's WPM zone
  accuracyTarget: number // 0.93 - 0.98 (controls simulated typo stalls)
  charIndex: number // exact character cursor in the passage
  charAccumulator: number
  stallRemainingSec: number // brief pause when bot mistypes a key
  progress: number // 0..100%
  liveWpm: number
  finishTimeMs: number | null
  seed: number
}

// Exact Nitro Type WPM matchmaking brackets
export const NITRO_WPM_ZONES: WpmZone[] = [
  { min: 1, max: 10, label: '1-10 WPM' },
  { min: 11, max: 20, label: '11-20 WPM' },
  { min: 21, max: 25, label: '21-25 WPM' },
  { min: 26, max: 30, label: '26-30 WPM' },
  { min: 31, max: 35, label: '31-35 WPM' },
  { min: 36, max: 40, label: '36-40 WPM' },
  { min: 41, max: 45, label: '41-45 WPM' },
  { min: 46, max: 50, label: '46-50 WPM' },
  { min: 51, max: 55, label: '51-55 WPM' },
  { min: 56, max: 60, label: '56-60 WPM' },
  { min: 61, max: 65, label: '61-65 WPM' },
  { min: 66, max: 70, label: '66-70 WPM' },
  { min: 71, max: 80, label: '71-80 WPM' },
  { min: 81, max: 90, label: '81-90 WPM' },
  { min: 91, max: 100, label: '91-100 WPM' },
  { min: 101, max: 110, label: '101-110 WPM' },
  { min: 111, max: 120, label: '111-120 WPM' },
  { min: 121, max: 140, label: '121-140 WPM' },
  { min: 141, max: 160, label: '141-160 WPM' },
  { min: 161, max: 180, label: '161-180 WPM' },
  { min: 181, max: 269, label: '181-269 WPM' },
  { min: 270, max: 320, label: '270+ WPM' },
]

/**
 * 1. Matchmaking Speed:
 *    - Signed-in: rolling average of last 10 races
 *    - Guest: last 1 race
 *    - Anti-sandbagging: if latest race is >= 40 WPM above prior average,
 *      immediately snap matchmaking WPM to the latest race.
 */
export function getNitroMatchmakingWpm(
  recentWpmsOldestToNewest: number[],
  isGuest: boolean,
  defaultWpm = 40,
): number {
  const valid = recentWpmsOldestToNewest.filter(v => Number.isFinite(v) && v > 0)
  if (!valid.length) return defaultWpm

  const latest = valid[valid.length - 1]
  if (isGuest) return Math.max(10, Math.round(latest))

  const last10 = valid.slice(-10)
  const prior = last10.slice(0, -1)

  if (prior.length > 0) {
    const priorAvg = prior.reduce((sum, v) => sum + v, 0) / prior.length
    if (latest - priorAvg >= 40) {
      return Math.max(10, Math.round(latest))
    }
  }

  const avg = last10.reduce((sum, v) => sum + v, 0) / last10.length
  return Math.max(10, Math.round(avg))
}

/**
 * 2. Resolve the player's exact Nitro Type WPM Zone.
 */
export function getNitroWpmZone(matchmakingWpm: number): WpmZone {
  const wpm = Math.max(1, Number.isFinite(matchmakingWpm) ? matchmakingWpm : 40)
  return (
    NITRO_WPM_ZONES.find(z => wpm >= z.min && wpm <= z.max) ??
    NITRO_WPM_ZONES[NITRO_WPM_ZONES.length - 1]
  )
}

/**
 * 3. Target passage character count (~30s race duration for any WPM zone).
 */
export function getNitroTargetPassageChars(matchmakingWpm: number): number {
  const wpm = Math.max(1, Number.isFinite(matchmakingWpm) ? matchmakingWpm : 40)
  const targetDurationSec = 30
  const chars = Math.round(((wpm * 5) / 60) * targetDurationSec)
  return Math.min(480, Math.max(90, chars))
}

/**
 * 4. Spawn 4 bots (for a 5-car race track) spread across the player's WPM zone.
 *    The lead bot sits slightly above the top of the zone to push the player's PR.
 */
export function createNitroBots(
  matchmakingWpm: number,
  options?: { count?: number; rng?: () => number },
): NitroBot[] {
  const zone = getNitroWpmZone(matchmakingWpm)
  const span = Math.max(4, zone.max - zone.min)
  const rng = options?.rng ?? Math.random

  const profiles = [
    { id: 'nt-1', name: 'Apex Bot', zonePos: 1.05, acc: 0.98 }, // top of zone (PR pusher)
    { id: 'nt-2', name: 'Turbo Bot', zonePos: 0.72, acc: 0.96 }, // upper-mid zone
    { id: 'nt-3', name: 'Clutch Bot', zonePos: 0.42, acc: 0.95 }, // mid zone
    { id: 'nt-4', name: 'Rookie Bot', zonePos: 0.12, acc: 0.93 }, // lower zone
  ]
  const limit = Math.max(0, Math.min(profiles.length, options?.count ?? profiles.length))

  return profiles.slice(0, limit).map((p, idx) => {
    const jitter = (rng() - 0.5) * 2 // ±1 WPM natural variance
    const targetWpm = Math.max(8, zone.min + span * p.zonePos + jitter)

    return {
      id: p.id,
      name: p.name,
      targetWpm,
      accuracyTarget: p.acc,
      charIndex: 0,
      charAccumulator: 0,
      stallRemainingSec: 0,
      progress: 0,
      liveWpm: 0,
      finishTimeMs: null,
      seed: (idx + 1) * 17.13 + rng() * 10,
    }
  })
}

/**
 * 5. Step bots forward on each requestAnimationFrame (delta-time safe).
 *    Zero mid-race rubber-banding; realistic rhythm waves + typo recovery stalls.
 */
export function stepNitroBots(
  bots: NitroBot[],
  totalChars: number,
  elapsedMs: number,
  rawDtSec: number,
  rng: () => number = Math.random,
): NitroBot[] {
  if (totalChars <= 0) return bots

  // Clamp dt so tab switches or lag spikes never teleport cars
  const dt = Math.min(Math.max(rawDtSec, 0), 0.1)
  const elapsedSec = elapsedMs / 1000

  return bots.map(bot => {
    if (bot.finishTimeMs !== null) return bot

    let { charIndex, charAccumulator, stallRemainingSec } = bot

    // 1. Reaction delay off the "GO!" light (0.25s - 0.55s)
    const reactionDelay = 0.25 + (bot.seed % 0.3)
    if (elapsedSec < reactionDelay) return bot

    // 2. Wait out simulated typo recovery pause
    if (stallRemainingSec > 0) {
      stallRemainingSec = Math.max(0, stallRemainingSec - dt)
      return { ...bot, stallRemainingSec }
    }

    // 3. Organic typing cadence (±10% rhythm wave)
    const rhythm =
      1 +
      Math.sin(elapsedSec * 1.1 + bot.seed) * 0.06 +
      Math.sin(elapsedSec * 2.7 + bot.seed * 1.4) * 0.04

    const charsPerSec = ((bot.targetWpm * rhythm) * 5) / 60
    charAccumulator += charsPerSec * dt

    // 4. Advance discrete characters
    while (charAccumulator >= 1 && charIndex < totalChars) {
      charAccumulator -= 1

      // Simulate occasional mistype based on bot accuracy
      if (rng() > bot.accuracyTarget) {
        stallRemainingSec = 0.14 + rng() * 0.14
        charAccumulator = 0
        break
      }

      charIndex += 1
    }

    const finished = charIndex >= totalChars
    const finishTimeMs = finished ? elapsedMs : null
    const progress = (charIndex / totalChars) * 100
    const liveWpm =
      elapsedSec > 0.5 ? Math.round(charIndex / 5 / (elapsedSec / 60)) : 0

    return {
      ...bot,
      charIndex,
      charAccumulator,
      stallRemainingSec,
      progress,
      liveWpm,
      finishTimeMs,
    }
  })
}

/**
 * 6. Strict finish ordering: finished racers by lowest finishTimeMs ascending,
 *    then active/unfinished racers by highest progress descending.
 */
export function rankNitroRacers<
  T extends { finishTimeMs: number | null; progress: number; left?: boolean; id?: string },
>(racers: T[]): T[] {
  return [...racers].sort(
    (a, b) =>
      (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity) ||
      Number(Boolean(a.left)) - Number(Boolean(b.left)) ||
      b.progress - a.progress ||
      String(a.id ?? '').localeCompare(String(b.id ?? '')),
  )
}
