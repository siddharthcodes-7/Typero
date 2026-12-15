import { useEffect, useRef } from 'react'
import { GlassModal } from '@/components/layout/GlassModal'

function AccountActions({ editURL }: {editURL: string}) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = host.current
    if (!container) return
    const release = window.TyperoCloud.mountAccount(container, editURL)
    return () => { release?.(); container.replaceChildren() }
  }, [editURL])
  return <div ref={host} className="account-actions" />
}

export function CloudSyncModal({ open, setOpen, editURL }: {
  open: boolean; setOpen: (open: boolean) => void; editURL: string
}) {
  return <GlassModal title="Account & Cloud Sync" open={open} setOpen={setOpen}>
    <AccountActions editURL={editURL} />
  </GlassModal>
}
