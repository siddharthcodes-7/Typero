import { GlassButton, GlassCounter, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { OBSIDIAN_ACCENT, useTyperoTheme } from '@/context/ThemeContext'
import { click, useDomValue } from '@/lib/controls'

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
    <div className="lab-stats"><GlassCounter value={Number(wpm)} /> WPM <span aria-hidden="true">·</span> <GlassCounter value={Number(accuracy)} />% accuracy</div>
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

export function HandGestureLab({ title, free, feedback, retry, back }: {
  title: string | null; free: boolean; feedback: string; retry: (() => void) | null; back: () => void
}) {
  const currentLanguage = useDomValue('.languages', 'data-language', 'Python')
  return <main id="practice-view" hidden={!title} className="gesture-lab practice">
    <div className="lab-header">
      <GlassButton material="tinted" className="glass-neutral" onClick={back}>← Course roadmap</GlassButton>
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
      <div id="lesson" tabIndex={0} role="region" aria-label="Code practice. Type the highlighted character. Escape restarts." />
    </BentoPanel>
    <div className="lab-toolbar">
      <div id="coach" role="status" aria-atomic="true">Loading code…</div>
      <LabControls free={free} />
    </div>
    <div className="board" aria-hidden="true"><div id="keyboard" /><div id="hands" className="hands-layer" /></div>
  </main>
}
