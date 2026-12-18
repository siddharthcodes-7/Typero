import { useEffect, useRef, useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { GlassModal } from '@/components/layout/GlassModal'
import { useAuth } from '@/context/AuthContext'
import { useTyperoTheme } from '@/context/ThemeContext'
import {
  BANNED_NOTICE_MESSAGE,
  BANNED_RESET_MESSAGE,
  MODERATION_KEY,
  readModerationState,
  resetAccountData,
  setLbOptOut,
} from '@/lib/antiCheat'
import { useSaveRevision } from '@/lib/controls'
import { readName } from '@/lib/runtime'

function GoogleIcon() {
  return (
    <span className="account-google-badge" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24">
        <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.3-2.04 3l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.46 0-.72-.06-1.4-.18-2.06H12Z" />
        <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.44l-3.3-2.56c-.9.6-2.05.96-3.32.96-2.55 0-4.7-1.72-5.48-4.04H3.1v2.64A10 10 0 0 0 12 22Z" />
        <path fill="#4A90E2" d="M6.52 13.92a5.98 5.98 0 0 1 0-3.84V7.44H3.1a10 10 0 0 0 0 9.12l3.42-2.64Z" />
        <path fill="#FBBC05" d="M12 6.04c1.46 0 2.78.5 3.82 1.5l2.86-2.86C16.95 3.06 14.7 2 12 2a10 10 0 0 0-8.9 5.44l3.42 2.64c.78-2.32 2.93-4.04 5.48-4.04Z" />
      </svg>
    </span>
  )
}

function LegacyCloudActions({ editURL }: { editURL: string }) {
  const host = useRef<HTMLDivElement>(null)
  const hasLegacyCloud = Boolean((window.TYPERO_SUPABASE as { url?: string } | undefined)?.url)
  useEffect(() => {
    const container = host.current
    if (!container || !hasLegacyCloud) return
    const release = window.TyperoCloud.mountAccount(container, editURL)
    return () => {
      release?.()
      container.replaceChildren()
    }
  }, [editURL, hasLegacyCloud])
  if (!hasLegacyCloud) return null
  return <div ref={host} className="account-actions" />
}

export function CloudSyncModal({
  open,
  setOpen,
  editURL,
}: {
  open: boolean
  setOpen: (open: boolean) => void
  editURL: string
}) {
  const { theme } = useTyperoTheme()
  const { user, profile, syncStatus, configured, signingIn, signInWithGoogle, signOut, syncNow } = useAuth()
  useSaveRevision([MODERATION_KEY, 'typero.blocklist.v1', 'typero.username'])
  const localModeration = readModerationState()
  const isBanned = Boolean(profile?.banned || localModeration.banned)
  const banReason = profile?.ban_reason || localModeration.banReason
  const bannedAtMs = profile?.banned_at ? Date.parse(profile.banned_at) : localModeration.bannedAt
  const strikeCount = Math.max(profile?.anticheat_strikes?.count ?? 0, localModeration.anticheatStrikes.count)
  const lbOptOut = Boolean(profile?.lb_opt_out ?? localModeration.lbOptOut)

  const handle = profile?.username || readName()
  const avatarUrl =
    profile?.avatar_url ||
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    ''

  const [confirmReset, setConfirmReset] = useState(false)
  const [resetStatus, setResetStatus] = useState('')

  useEffect(() => {
    if (!open) {
      setConfirmReset(false)
      setResetStatus('')
    }
  }, [open])

  function handleToggleOptOut(enabled: boolean) {
    if (isBanned) return
    setLbOptOut(enabled)
    window.TyperoFeedback?.(enabled ? 'Leaderboard Opt-Out enabled for local practice' : 'Leaderboard Opt-Out disabled')
  }

  function handleResetAccount() {
    if (isBanned) {
      setResetStatus(BANNED_RESET_MESSAGE)
      window.TyperoFeedback?.(BANNED_RESET_MESSAGE)
      return
    }
    if (!confirmReset) {
      setConfirmReset(true)
      setResetStatus('Click Confirm Reset Account to clear local stats. Blocklist records remain intact.')
      return
    }
    const res = resetAccountData()
    if (!res.ok) {
      setResetStatus(res.error ?? BANNED_RESET_MESSAGE)
      window.TyperoFeedback?.(res.error ?? BANNED_RESET_MESSAGE)
      return
    }
    setConfirmReset(false)
    setOpen(false)
    location.assign('/welcome')
  }

  const bannedDate = bannedAtMs ? new Date(bannedAtMs).toLocaleDateString() : ''
  const syncLabel = syncStatus === 'synced' ? 'Cloud Synced' : syncStatus === 'syncing' ? 'Syncing…' : 'Offline Sync'

  return (
    <GlassModal title="Account & Cloud Sync" open={open} setOpen={setOpen}>
      <div className="account-modal-stack">
        {isBanned && (
          <section className="ban-notice-card" role="alert" aria-label="Account ban status">
            <div className="ban-notice-head">
              <strong>Account Banned</strong>
              {bannedDate && <span className="muted font-mono-tabular">{bannedDate}</span>}
            </div>
            <p className="ban-notice-copy">
              {banReason ? `${banReason}. ` : ''}
              {BANNED_NOTICE_MESSAGE}
            </p>
            <p className="ban-notice-appeal muted">
              Appeal: preserve your session logs and contact moderation@typero.app for @{handle || 'driver'}.
            </p>
          </section>
        )}

        <section className="account-moderation-card" aria-label="Google authentication and cloud sync">
          {user ? (
            <>
              <div className="account-identity-row">
                <div className="account-identity-user">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="account-modal-avatar" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="account-modal-avatar-fallback" aria-hidden="true">
                      {(handle || 'DR').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <div className="account-identity-name">@{handle}</div>
                    {user.email && <div className="muted account-identity-email">{user.email}</div>}
                  </div>
                </div>
                <span className={`account-sync-pill${syncStatus === 'synced' ? ' is-synced' : ''}`} role="status">
                  {syncLabel}
                </span>
              </div>
              <div className="inline-actions">
                <GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => void syncNow()}>
                  Sync now
                </GlassButton>
                {!isBanned && (
                  <a className="platform-button" href={editURL}>
                    Change username
                  </a>
                )}
                <GlassButton size="sm" material="tinted" className="glass-neutral" onClick={() => void signOut()}>
                  Sign Out
                </GlassButton>
              </div>
            </>
          ) : (
            <>
              <div className="account-google-cta">
                <GlassButton
                  size="md"
                  material="tinted"
                  disabled={!configured || signingIn}
                  className={`${configured ? 'glass-primary' : 'glass-neutral'} account-google-btn`}
                  onClick={() => void signInWithGoogle()}
                >
                  <GoogleIcon />
                  <span>{signingIn ? 'Connecting…' : 'Continue with Google'}</span>
                </GlassButton>
                {!isBanned && (
                  <a className="platform-button" href={editURL}>
                    Change username
                  </a>
                )}
              </div>
              <p className="account-moderation-help muted">
                Sync your stars, settings, stats, and Garage across devices.
              </p>
              {!configured && (
                <p className="account-moderation-help muted" role="status">
                  Cloud sync is currently offline — Guest Mode is saving all progress locally.
                </p>
              )}
            </>
          )}
        </section>

        <LegacyCloudActions editURL={editURL} />

        <section className="account-moderation-card" aria-label="Leaderboard and assistive input preferences">
          <div className="account-switch-row">
            <Switch
              checked={lbOptOut}
              disabled={isBanned}
              label="Leaderboard Opt-Out"
              size="md"
              labelSide="left"
              theme={theme}
              onChange={handleToggleOptOut}
            />
          </div>
          <p className="account-moderation-help muted">
            Intended for QMK, stenography, or assistive hardware setups. Excludes your account from leaderboards and
            competitive Race VS rankings, and relaxes bot-timing checks for local personal practice while keeping basic
            sanity limits.
          </p>
          {strikeCount > 0 && !isBanned && (
            <p className="account-strike-note font-mono-tabular" role="status">
              Active anti-cheat strikes: {strikeCount} / 3 (decays after 7 days of clean runs)
            </p>
          )}
        </section>

        <section className="account-moderation-card" aria-label="Account data management">
          <div className="account-reset-row">
            <GlassButton
              size="sm"
              material="tinted"
              className="glass-neutral"
              aria-disabled={isBanned}
              onClick={handleResetAccount}
            >
              {confirmReset && !isBanned ? 'Confirm Reset Account' : 'Reset Account'}
            </GlassButton>
            {confirmReset && !isBanned && (
              <GlassButton
                size="sm"
                material="tinted"
                className="glass-neutral"
                onClick={() => {
                  setConfirmReset(false)
                  setResetStatus('')
                }}
              >
                Cancel
              </GlassButton>
            )}
          </div>
          <p
            id="account-reset-status"
            role="status"
            className={isBanned || resetStatus === BANNED_RESET_MESSAGE ? 'field-error' : 'muted'}
          >
            {resetStatus || (isBanned ? BANNED_RESET_MESSAGE : 'Clears progress, PBs, XP, and history while preserving integrity records.')}
          </p>
        </section>
      </div>
    </GlassModal>
  )
}
