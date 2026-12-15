import type { ReactNode } from 'react'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'

export function GlassModal({ title, open, setOpen, children, wide = false }: {
  title: string; open: boolean; setOpen: (open: boolean) => void; children: ReactNode; wide?: boolean
}) {
  return <GlassDialog open={open} onOpenChange={setOpen}>
    <GlassDialogContent data-typero-overlay="" className={wide ? 'typero-modal typero-modal-wide' : 'typero-modal'}>
      <div className="typero-modal-heading">
        <GlassDialogTitle>{title}</GlassDialogTitle>
        <GlassDialogClose>Close</GlassDialogClose>
      </div>
      <div className="typero-modal-scroll">{children}</div>
    </GlassDialogContent>
  </GlassDialog>
}
