import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

// Singleton instance — one client shared across the whole browser session.
// Creating multiple clients causes auth-lock contention ("Lock was released
// because another request stole it") and intermittent fetch failures.
let browserClient: SupabaseClient | undefined

export function createClient() {
  if (browserClient) return browserClient

  // Preview build with sample data. NEXT_PUBLIC_DEMO is inlined at build
  // time, so none of this reaches a normal build.
  if (process.env.NEXT_PUBLIC_DEMO === '1') {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { demoClient } = require('@/demo/client')
    const { installDemoApi } = require('@/demo/api')
    /* eslint-enable @typescript-eslint/no-require-imports */
    installDemoApi()
    browserClient = demoClient as SupabaseClient
    return browserClient
  }

  browserClient = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  return browserClient
}
