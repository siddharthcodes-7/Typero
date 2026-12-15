import { useEffect, useRef, useState } from 'react'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { GlassModal } from '@/components/layout/GlassModal'
import { OBSIDIAN_ACCENT, useTyperoTheme } from '@/context/ThemeContext'
import { useSaveRevision } from '@/lib/controls'
import type { Run } from '@/lib/runtime'

const analyticsKeys = ['typero.progress.v1', 'typero.telemetry.v1']

function SpeedRange({ points }: {points: number}) {
  const {theme} = useTyperoTheme()
  const [second, setSecond] = useState(points - 1)
  useEffect(() => {
    const output = document.querySelector('#typero-analytics output')
    if (!output) return
    const read = () => setSecond(Number.parseInt(output.textContent ?? '', 10) || 0)
    const observer = new MutationObserver(read)
    observer.observe(output, {childList: true, subtree: true})
    read()
    return () => observer.disconnect()
  }, [points])
  return <RangeSlider value={second} min={0} max={points - 1} step={1} size="md" label="Inspect typing second"
    color={theme === 'dark' ? OBSIDIAN_ACCENT : '#3d403a'} theme={theme} startIcon="none" endIcon="none"
    onChange={value => {
      setSecond(value)
      const input = document.querySelector<HTMLInputElement>('#typero-analytics input[type=range]')
      if (input) {
        input.value = String(value)
        input.dispatchEvent(new Event('input', {bubbles: true}))
      }
    }} />
}

function ShareImage({ result }: {result: Run}) {
  const host = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const preview = useRef<HTMLCanvasElement | null>(null)
  const [message, showMessage] = useState('')
  useEffect(() => {
    if (!open) return
    preview.current = window.TyperoShare.makeCard(result)
    host.current?.replaceChildren(preview.current)
  }, [open, result])
  async function copy() {
    try {
      const canvas = preview.current ?? window.TyperoShare.makeCard(result)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(data => data ? resolve(data) : reject(new Error('PNG encoding failed')), 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({'image/png': blob})])
      window.TyperoFeedback?.('Result card copied')
    } catch {
      showMessage('Clipboard unavailable. You can download your result card.')
      setOpen(true)
    }
  }
  function download() {
    const canvas = preview.current ?? window.TyperoShare.makeCard(result)
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = 'typero-result.png'
    link.click()
  }
  return <div className="analytics-share">
    <GlassActionButton material="tinted" className="glass-primary" size="lg" onAction={copy} resetAfter={700}>Copy result card</GlassActionButton>
    <GlassButton material="tinted" className="glass-neutral" size="lg" onClick={() => {showMessage(''); setOpen(true)}}>Preview PNG</GlassButton>
    <GlassModal title="Share result card" open={open} setOpen={setOpen} wide>
      <div ref={host} className="share-preview" role="img" aria-label={result.wpm + ' WPM, ' + result.accuracy + '% accuracy'} />
      {message && <p role="status">{message}</p>}
      <GlassButton material="tinted" className="glass-primary" onClick={download}>Download PNG</GlassButton>
    </GlassModal>
  </div>
}

export function PostRunAnalytics({ ready }: {ready: boolean}) {
  const revision = useSaveRevision(analyticsKeys)
  const data = window.TyperoProgress.read<{runs?: Run[]}>('typero.telemetry.v1', {}).runs?.[0]
  useEffect(() => { if (ready) window.TyperoAnalytics.show() }, [ready, revision])
  return <main className="progress-page">
    <section id="typero-analytics" aria-label="Typing analytics" tabIndex={-1} />
    {ready && data && <div className="progress-tools">
      {(data.points?.length ?? 0) > 1 && <SpeedRange key={revision} points={data.points!.length} />}
      <ShareImage result={data} />
    </div>}
  </main>
}
