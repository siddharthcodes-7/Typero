import type { ReactNode } from 'react'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { useTyperoTheme } from '@/context/ThemeContext'

export function GlassModal({ title, open, setOpen, children, wide = false }: {
  title: string; open: boolean; setOpen: (open: boolean) => void; children: ReactNode; wide?: boolean
}) {
  const { theme } = useTyperoTheme()
  const isDark = theme === 'dark'
  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogContent
        data-typero-overlay=""
        dim={isDark ? 0.72 : 0.42}
        tint={0.96}
        blur={18}
        optics={{
          bendDepth: 0,
          refraction: 0,
          saturation: 1,
          frostMix: 1,
          frostEdge: 0,
          ...(isDark
            ? { tintColor: '#0d0d10', tint: 0.96, borderColor: '#ffffff', borderAlpha: 0.14 }
            : { tintColor: '#ffffff', tint: 0.96, borderColor: '#000000', borderAlpha: 0.10 }),
        }}
        className={wide ? 'typero-modal typero-modal-wide' : 'typero-modal'}
      >
        <div className="typero-modal-heading">
          <GlassDialogTitle>{title}</GlassDialogTitle>
          <GlassDialogClose>Close</GlassDialogClose>
        </div>
        <div className="typero-modal-scroll">{children}</div>
      </GlassDialogContent>
    </GlassDialog>
  )
}
