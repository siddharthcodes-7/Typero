type Voice = [frequency: number, end: number, duration: number, wave: OscillatorType]
const voices: Record<string, Voice[]> = {
  click: [[1550, 740, .036, 'triangle']],
  mechanical: [[240, 125, .065, 'triangle'], [960, 360, .021, 'square']],
  pop: [[490, 145, .065, 'sine']],
  typewriter: [[1200, 330, .027, 'square'], [330, 110, .065, 'triangle']],
  beep: [[660, 660, .075, 'sine']],
  damage: [[310, 70, .16, 'sawtooth']],
  buzz: [[130, 110, .13, 'triangle'], [64, 55, .12, 'square']],
  soft: [[330, 225, .11, 'sine']],
  warning: [[880, 880, .16, 'sine']],
}

let context: AudioContext | undefined

export function unlockTypeAudio() {
  if (typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
    return context
  } catch {
    return undefined
  }
}

export function playTypeSound(name: string, volume: number) {
  const voice = voices[name]
  if (!voice || volume <= 0) return
  const audio = unlockTypeAudio()
  if (!audio) return
  try {
    const now = audio.currentTime
    for (const [frequency, end, duration, wave] of voice) {
      const oscillator = audio.createOscillator()
      const envelope = audio.createGain()
      oscillator.type = wave
      oscillator.frequency.setValueAtTime(frequency, now)
      oscillator.frequency.exponentialRampToValueAtTime(end, now + duration)
      envelope.gain.setValueAtTime(.001, now)
      envelope.gain.linearRampToValueAtTime(Math.max(.001, volume / 100 * .12 / voice.length), now + .006)
      envelope.gain.exponentialRampToValueAtTime(.001, now + duration)
      oscillator.connect(envelope).connect(audio.destination)
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
      oscillator.start(now)
      oscillator.stop(now + duration)
    }
  } catch {
    // Audio can be unavailable in a muted or restricted browser context.
  }
}
