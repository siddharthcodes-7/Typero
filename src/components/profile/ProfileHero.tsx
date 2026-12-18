import { useEffect, useState, type FormEvent } from 'react'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { BentoPanel } from '@/components/layout/BentoPanel'
import { GlassModal } from '@/components/layout/GlassModal'
import { SupercarSvg } from '@/components/race/SupercarSvg'
import { useAuth } from '@/context/AuthContext'
import { BANNED_NOTICE_MESSAGE, BANNED_RESET_MESSAGE, canUseUsername } from '@/lib/antiCheat'
import { formatDurationHms, type ProfileSnapshot } from '@/lib/profileStats'

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
      <path d="M12 20h9" strokeLinecap="round" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L11 4.93" strokeLinecap="round" />
      <path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 1 0 7.07 7.07L13 19.07" strokeLinecap="round" />
    </svg>
  )
}

export function ProfileHero({ snapshot }: { snapshot: ProfileSnapshot }) {
  const { user, profile, updateCloudUsername } = useAuth()
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState(snapshot.username)
  const [error, setError] = useState('')
  const avatarUrl =
    profile?.avatar_url ||
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    ''

  useEffect(() => {
    if (!editOpen) return
    setDraft(snapshot.username)
    setError('')
  }, [editOpen, snapshot.username])

  const initials = snapshot.username.slice(0, 2).toUpperCase()
  const joinedLabel = new Date(snapshot.joinedAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  async function handleSaveUsername(event: FormEvent) {
    event.preventDefault()
    const clean = draft.trim().replace(/^@+/, '')
    const check = canUseUsername(clean, snapshot.moderation)
    if (!check.ok) {
      setError(check.error ?? 'Enter 2–24 letters, numbers, dots, underscores or hyphens.')
      return
    }
    try {
      const cloudRes = await updateCloudUsername(clean)
      if (!cloudRes.ok) {
        setError(cloudRes.error ?? 'Unable to update username.')
        return
      }
      const prev = window.TyperoProgress.read<{ joinedAt?: number }>('typero.profile.v1', {})
      localStorage.setItem('typero.username', clean)
      localStorage.setItem(
        'typero.profile.v1',
        JSON.stringify({ name: clean, joinedAt: prev.joinedAt ?? snapshot.joinedAt, updatedAt: Date.now() }),
      )
      window.dispatchEvent(new CustomEvent('typero:save', { detail: 'typero.username' }))
      setEditOpen(false)
      window.TyperoFeedback?.(`Username updated to @${clean}`)
    } catch {
      setError('Allow browser storage to save your username.')
    }
  }

  async function handleCopyStats() {
    const summary = [
      `Typero Profile · @${snapshot.username} (Lv. ${snapshot.level.level})`,
      `Streak: ${snapshot.streak}d · Time Typing: ${formatDurationHms(snapshot.headline.totalTimeMs)}`,
      `Sessions: ${snapshot.headline.sessionsCompleted}/${snapshot.headline.sessionsStarted} · Est. Words: ${snapshot.headline.estWordsTyped}`,
      typeof window !== 'undefined' ? window.location.href : '',
    ]
      .filter(Boolean)
      .join('\n')
    try {
      await navigator.clipboard.writeText(summary)
      window.TyperoFeedback?.('Profile stats copied to clipboard')
    } catch {
      window.TyperoFeedback?.('Clipboard permission unavailable')
    }
  }

  const equippedCar = snapshot.raceStats.equippedCar

  return (
    <BentoPanel className="profile-hero" aria-label="Profile overview">
      <div className="profile-hero-left">
        <div className="profile-identity">
          <div className="profile-avatar" style={{ ['--car-accent' as string]: equippedCar?.color ?? '#ff375f' }}>
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="profile-avatar-img" referrerPolicy="no-referrer" />
            ) : equippedCar ? (
              <SupercarSvg className="profile-avatar-car" color={equippedCar.color} />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="profile-identity-meta">
            <div className="profile-name-row">
              <h1>@{snapshot.username}</h1>
            </div>
            <p className="profile-subtitle">
              <span>Joined {joinedLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="profile-streak-inline">
                <span className="profile-streak-dot" aria-hidden="true" />
                Current streak: {snapshot.streak} {snapshot.streak === 1 ? 'day' : 'days'}
              </span>
            </p>
          </div>
        </div>

        <div className="profile-xp-block">
          <div className="profile-xp-head">
            <span className="profile-level-pill font-mono-tabular">Lv. {snapshot.level.level}</span>
            <span className="muted font-mono-tabular">
              {snapshot.level.intoLevel} / {snapshot.level.nextLevelXp} XP
            </span>
          </div>
          <div className="profile-xp-track" role="progressbar" aria-valuenow={snapshot.level.intoLevel} aria-valuemax={snapshot.level.nextLevelXp} aria-label={`Level ${snapshot.level.level} XP progress`}>
            <div className="profile-xp-fill" style={{ width: `${snapshot.level.pct}%` }} />
          </div>
        </div>

        {snapshot.moderation.banned && (
          <div className="ban-notice-card" role="alert" aria-label="Account moderation notice">
            <div className="ban-notice-head">
              <strong>Account Banned</strong>
              {snapshot.moderation.bannedAt && (
                <span className="muted font-mono-tabular">
                  {new Date(snapshot.moderation.bannedAt).toLocaleDateString()}
                </span>
              )}
            </div>
            <p className="ban-notice-copy">{BANNED_NOTICE_MESSAGE}</p>
            <p className="ban-notice-appeal muted">
              {snapshot.moderation.banReason ? `Reason: ${snapshot.moderation.banReason}. ` : ''}
              Appeal: contact moderation@typero.app with your handle @{snapshot.username}.
            </p>
          </div>
        )}
      </div>

      <div className="profile-hero-right">
        <div className="profile-hero-actions">
          <GlassButton
            size="sm"
            material="tinted"
            className="glass-neutral"
            aria-label="Edit Username"
            aria-disabled={snapshot.moderation.banned}
            onClick={() => {
              if (snapshot.moderation.banned) {
                window.TyperoFeedback?.(BANNED_RESET_MESSAGE)
                return
              }
              setEditOpen(true)
            }}
          >
            <PencilIcon />
            <span>Edit Username</span>
          </GlassButton>
          <GlassButton
            size="sm"
            material="tinted"
            className="glass-neutral"
            aria-label="Copy Stats"
            onClick={() => void handleCopyStats()}
          >
            <CopyIcon />
            <span>Copy Stats</span>
          </GlassButton>
        </div>

        <dl className="profile-headline-metrics font-mono-tabular">
          <div>
            <dt>Sessions Started</dt>
            <dd>{snapshot.headline.sessionsStarted}</dd>
          </div>
          <div>
            <dt>Sessions Completed</dt>
            <dd>
              {snapshot.headline.sessionsCompleted}
              <span className="profile-rate-sub">{snapshot.headline.completionRate}%</span>
            </dd>
          </div>
          <div>
            <dt>Time Typing</dt>
            <dd>{formatDurationHms(snapshot.headline.totalTimeMs)}</dd>
          </div>
          <div>
            <dt>Est. Words Typed</dt>
            <dd>{snapshot.headline.estWordsTyped.toLocaleString()}</dd>
          </div>
        </dl>
      </div>

      <GlassModal title="Edit Username" open={editOpen} setOpen={setEditOpen}>
        <form className="profile-edit-form" onSubmit={handleSaveUsername} noValidate>
          <label htmlFor="profile-username-input">Username</label>
          <div className="username-field" data-invalid={Boolean(error) || undefined}>
            <span className="username-at" aria-hidden="true">@</span>
            <input
              id="profile-username-input"
              type="text"
              className="username-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={24}
              value={draft}
              onChange={e => {
                setDraft(e.target.value.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24))
                setError('')
              }}
              aria-describedby="profile-username-help"
              aria-invalid={Boolean(error)}
            />
          </div>
          <p id="profile-username-help" className={error ? 'field-error' : 'muted'}>
            {error || 'Use 2–24 letters, numbers, dots, underscores or hyphens.'}
          </p>
          <div className="modal-actions">
            <GlassButton type="button" material="tinted" className="glass-neutral" onClick={() => setEditOpen(false)}>
              Cancel
            </GlassButton>
            <GlassActionButton type="submit" material="tinted" className="glass-primary" onAction={() => {}} resetAfter={250}>
              Save username
            </GlassActionButton>
          </div>
        </form>
      </GlassModal>
    </BentoPanel>
  )
}
