import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function isValidSupabaseConfig(url: unknown, anonKey: unknown): { url: string; anonKey: string } | null {
  if (typeof url !== 'string' || typeof anonKey !== 'string') return null
  const cleanUrl = url.trim()
  const cleanKey = anonKey.trim()
  if (!cleanUrl || !cleanKey) return null
  if (cleanUrl.includes('your-project.supabase.co') || cleanKey === 'your-anon-key') return null
  if (cleanKey.startsWith('sb_secret_')) return null

  try {
    const parsed = new URL(cleanUrl)
    const isSecureOrigin =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))
    if (!isSecureOrigin || parsed.username || parsed.password) return null

    const parts = cleanKey.split('.')
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
      if (payload.role === 'service_role') return null
    }
    return { url: parsed.origin, anonKey: cleanKey }
  } catch {
    return null
  }
}

const config = isValidSupabaseConfig(
  import.meta.env?.VITE_SUPABASE_URL,
  import.meta.env?.VITE_SUPABASE_ANON_KEY,
)

export const isSupabaseConfigured = Boolean(
  import.meta.env?.VITE_SUPABASE_URL &&
  import.meta.env?.VITE_SUPABASE_ANON_KEY &&
  config,
)

/** Browser Supabase client, or `null` when running in default Guest Mode without env keys. */
export const supabase: SupabaseClient | null = config
  ? createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
