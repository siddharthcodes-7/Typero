import { GlassModal } from '@/components/layout/GlassModal'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { useSaveRevision } from '@/lib/controls'

const garageKeys = ['typero.garage.v1', 'typero.progress.v1']

export function GarageModal({ open, setOpen }: {open: boolean; setOpen: (open: boolean) => void}) {
  useSaveRevision(garageKeys)
  const progress = window.TyperoProgress
  const stats = progress.getStats()
  return <GlassModal title="Garage" open={open} setOpen={setOpen} wide>
    <p className="muted">{stats.peak} peak WPM · {stats.streak}-day streak · {stats.wins} Lethal wins</p>
    <div className="reward-grid">
      {[['car', 'Car skins'], ['trail', 'Neon trails'], ['hand', 'Hand materials']].map(([group, label]) => <section key={group} className="reward-group">
        <h3>{label}</h3>
        {group !== 'car' && <GlassButton material="tinted" className="glass-neutral" onClick={() => {
          progress.equip(group, '')
          window.TyperoFeedback?.('Default restored')
        }}>Use default</GlassButton>}
        {progress.registry.filter(item => item.group === group).map(item => {
          const unlocked = item.meets(stats)
          const equipped = progress.selected(group)?.id === item.id
          return <button type="button" key={item.id} aria-pressed={equipped} disabled={!unlocked} className="reward-item" onClick={() => {
            progress.equip(group, item.id)
            window.TyperoFeedback?.(item.label + ' equipped')
          }}>
            {group === 'car'
              ? <span className="reward-car-preview" style={{color: item.color}} aria-hidden="true"
                  dangerouslySetInnerHTML={{__html: window.TyperoSupercar}} />
              : <span className="reward-swatch" style={{backgroundColor: item.color}} aria-hidden="true" />}
            <span>{item.label}<small>{equipped ? 'Equipped' : unlocked ? 'Equip' : item.rule}</small></span>
          </button>
        })}
      </section>)}
    </div>
  </GlassModal>
}
