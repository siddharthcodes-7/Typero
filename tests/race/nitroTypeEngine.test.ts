import { describe, expect, it } from 'vitest'
import {
  NITRO_WPM_ZONES,
  createNitroBots,
  getNitroMatchmakingWpm,
  getNitroTargetPassageChars,
  getNitroWpmZone,
  rankNitroRacers,
  stepNitroBots,
} from '@/utils/nitroTypeEngine'

describe('Nitro Type WPM-Zone Engine', () => {
  it('defines all 22 exact Nitro Type WPM brackets', () => {
    expect(NITRO_WPM_ZONES).toHaveLength(22)
    expect(NITRO_WPM_ZONES[0]).toEqual({ min: 1, max: 10, label: '1-10 WPM' })
    expect(NITRO_WPM_ZONES[21]).toEqual({ min: 270, max: 320, label: '270+ WPM' })
  })

  it('computes matchmaking WPM for guests, signed-in 10-race average, and anti-sandbagging snap', () => {
    expect(getNitroMatchmakingWpm([], true)).toBe(40)
    expect(getNitroMatchmakingWpm([], false)).toBe(40)
    expect(getNitroMatchmakingWpm([35, 88], true)).toBe(88)
    expect(getNitroMatchmakingWpm([5, 6], true)).toBe(10)

    const twelveRaces = [20, 20, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88]
    // Last 10 average = (70+72+74+76+78+80+82+84+86+88)/10 = 79
    expect(getNitroMatchmakingWpm(twelveRaces, false)).toBe(79)

    // Anti-sandbagging: prior avg ~50, latest = 95 (+45 >= 40) -> snaps immediately to 95
    expect(getNitroMatchmakingWpm([48, 50, 52, 95], false)).toBe(95)
    // Below +40 threshold keeps rolling average
    expect(getNitroMatchmakingWpm([50, 50, 85], false)).toBe(62)
  })

  it('resolves exact WPM zones without underflow fallback to 270+', () => {
    expect(getNitroWpmZone(0).label).toBe('1-10 WPM')
    expect(getNitroWpmZone(40).label).toBe('36-40 WPM')
    expect(getNitroWpmZone(53).label).toBe('51-55 WPM')
    expect(getNitroWpmZone(115).label).toBe('111-120 WPM')
    expect(getNitroWpmZone(250).label).toBe('181-269 WPM')
    expect(getNitroWpmZone(310).label).toBe('270+ WPM')
  })

  it('scales target passage length between 90 and 480 chars (~30s race)', () => {
    expect(getNitroTargetPassageChars(10)).toBe(90)
    expect(getNitroTargetPassageChars(40)).toBe(100)
    expect(getNitroTargetPassageChars(100)).toBe(250)
    expect(getNitroTargetPassageChars(240)).toBe(480)
  })

  it('spawns 4 bots spread cleanly inside/at top of the player WPM zone', () => {
    const bots = createNitroBots(85) // zone 81-90 WPM
    expect(bots).toHaveLength(4)
    expect(bots.map(b => b.name)).toEqual(['Apex Bot', 'Turbo Bot', 'Clutch Bot', 'Rookie Bot'])
    for (const bot of bots) {
      expect(bot.targetWpm).toBeGreaterThanOrEqual(80)
      expect(bot.targetWpm).toBeLessThanOrEqual(92)
      expect(bot.progress).toBe(0)
      expect(bot.finishTimeMs).toBeNull()
    }
    expect(bots[0].targetWpm).toBeGreaterThan(bots[3].targetWpm)
  })

  it('steps bots with reaction delay, clamped dt, typo stalls, and discrete progress', () => {
    const bots = createNitroBots(60) // ~5 chars/sec
    const idleEarly = stepNitroBots(bots, 150, 150, 0.05, () => 0.5)
    expect(idleEarly.every(b => b.charIndex === 0)).toBe(true)

    // Large dt spike (e.g. tab backgrounded 10s) must clamp to 0.1s so cars never teleport
    const afterSpike = stepNitroBots(bots, 200, 1000, 10, () => 0.5)
    for (const bot of afterSpike) {
      expect(bot.charIndex).toBeLessThanOrEqual(2)
    }

    // Typo stall when rng > accuracyTarget freezes progress for 0.14s-0.28s
    let sim = bots.map(b => ({ ...b, targetWpm: 120, accuracyTarget: 0.9, seed: 0 }))
    const stalled = stepNitroBots(sim, 200, 800, 0.1, () => 0.99)
    expect(stalled[0].stallRemainingSec).toBeGreaterThan(0.13)
    expect(stalled[0].stallRemainingSec).toBeLessThanOrEqual(0.29)

    // Deterministic progression to finish line
    sim = bots
    let elapsed = 0
    for (let step = 0; step < 800; step++) {
      elapsed += 50
      sim = stepNitroBots(sim, 150, elapsed, 0.05, () => 0.1)
    }
    expect(sim.every(b => b.finishTimeMs !== null && b.progress === 100)).toBe(true)
  })

  it('ranks finished racers strictly by finishTimeMs ascending and unfinished by progress descending', () => {
    const ranked = rankNitroRacers([
      { id: 'slow-unfinished', finishTimeMs: null, progress: 42 },
      { id: 'second-finisher', finishTimeMs: 18400, progress: 100 },
      { id: 'leader-unfinished', finishTimeMs: null, progress: 88 },
      { id: 'first-finisher', finishTimeMs: 18150, progress: 100 },
    ])
    expect(ranked.map(r => r.id)).toEqual([
      'first-finisher',
      'second-finisher',
      'leader-unfinished',
      'slow-unfinished',
    ])
  })
})
