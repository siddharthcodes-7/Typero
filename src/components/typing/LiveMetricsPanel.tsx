import { GlassButton, GlassCounter } from '@/components/liquid-glass'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { click, useDomValue } from '@/lib/controls'

function Metric({ label, node, suffix = '', primary = false }: {label: string; node: string; suffix?: string; primary?: boolean}) {
  const value = Number.parseFloat(useDomValue(node, undefined, '0')) || 0
  return <div className={primary ? 'run-stat run-stat-primary' : 'run-stat'}>
    <dt>{label}</dt><dd><GlassCounter value={suffix === 's' ? Math.ceil(value) : value} />{suffix && <span>{suffix}</span>}</dd>
  </div>
}

export function LiveMetricsPanel({ lines }: {lines: boolean}) {
  const lineCount = useDomValue('#lines-prog', undefined, '0 / 15')
  return <BentoPanel className="run-metrics" aria-label="Live run">
    <h2>Live run</h2>
    <dl>
      <Metric label="Words per minute" node="#wpm" primary />
      <Metric label="Accuracy" node="#acc" suffix="%" />
      <Metric label="Time" node="#time" suffix="s" />
      {lines && <div className="run-stat"><dt>Lines</dt><dd>{lineCount}</dd></div>}
    </dl>
    <GlassButton size="lg" material="clear" pull onClick={() => click('#restart')} aria-label="Restart problem (Escape)">Restart <kbd>Esc</kbd></GlassButton>
    <div className="progress" role="progressbar" aria-label="Test progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}><i /></div>
    <div id="live-stats" hidden>
      <span id="wpm">0</span><span id="acc">100%</span><span id="time">30.0s</span><span id="lines-stat"><span id="lines-prog">0 / 15</span></span>
      <button id="restart" data-action="restart" type="button">Restart</button>
    </div>
  </BentoPanel>
}
