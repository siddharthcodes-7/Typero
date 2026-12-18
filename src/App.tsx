import { useEffect, useState } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { UsernameGate } from '@/components/account/UsernameGate'
import { CourseHub } from '@/components/learn/CourseHub'
import { RaceArena } from '@/components/race/RaceArena'
import { TypingStage } from '@/components/typing/TypingStage'
import { PostRunAnalytics } from '@/components/typing/PostRunAnalytics'
import { MonkeyTypePage } from '@/pages/MonkeyTypePage'
import { ProfilePage } from '@/pages/ProfilePage'
import { NgramTypePage } from '@/pages/NgramTypePage'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { pageRuntime, type Route } from '@/lib/runtime'

export function App({ route }: {route: Route}) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    window.TyperoFeedback = message => { toast(message) }
    pageRuntime(route).then(() => setReady(true)).catch(() => setError('Typero could not load this screen. Reload to try again.'))
    return () => { delete window.TyperoFeedback }
  }, [route])
  return <ThemeProvider>
    <AuthProvider>
      {route === 'welcome' ? <UsernameGate /> :
        <AppShell route={route}>
          {error && <p role="alert" className="field-error">{error}</p>}
          {route === 'type' && <MonkeyTypePage />}
          {route === 'practice' && <TypingStage />}
          {route === 'learn' && <CourseHub ready={ready} />}
          {route === 'ngram' && <NgramTypePage />}
          {route === 'race' && <RaceArena ready={ready} />}
          {route === 'progress' && <PostRunAnalytics ready={ready} />}
          {route === 'profile' && <ProfilePage ready={ready} />}
        </AppShell>
      }
      <GlassToaster gather={false} side="bottom" align="end" />
    </AuthProvider>
  </ThemeProvider>
}
