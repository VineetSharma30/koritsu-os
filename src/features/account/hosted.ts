import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { setStorageOwner } from '../../core/account-scope.ts'

interface HostedAccount {
  client: SupabaseClient
  user: User | null
}
declare global {
  interface Window {
    koritsuAccount?: HostedAccount
  }
}
export const handleDomain = '@accounts.koritsu.invalid'
export function hostedAccount(): HostedAccount {
  const top = window.top!
  if (!top.koritsuAccount) {
    top.koritsuAccount = {
      client: createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        {
          auth: {
            storage: top.sessionStorage,
            flowType: 'pkce',
            storageKey: 'koritsu.hosted.auth',
          },
        },
      ),
      user: null,
    }
  }
  return top.koritsuAccount
}
export async function initializeAccount() {
  const state = hostedAccount()
  if (window === window.top) {
    const {
      data: { session },
      error,
    } = await state.client.auth.getSession()
    if (error) throw error
    if (session) {
      const { data, error } = await state.client.auth.getUser()
      if (error && error.status !== 401 && error.status !== 403) throw error
      state.user = data.user
    }
    state.client.auth.onAuthStateChange((_event, next) => {
      if (state.user && next?.user.id !== state.user.id) {
        state.user = null
        location.reload()
      }
    })
  }
  if (state.user) setStorageOwner(state.user.id)
  return !!state.user
}
export async function googleAvailable() {
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL + '/auth/v1/settings', {
    headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(6000),
  })
  return response.ok && (await response.json()).external?.google === true
}
export async function startGoogleLogin() {
  const { error } = await hostedAccount().client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + '/', queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
}
export async function loginWithHandle(
  name: string,
  password: string,
  create: boolean,
  starter = 'empty',
) {
  const handle = name.trim().toLowerCase()
  if (!/^[a-z][a-z0-9_-]{0,30}$/.test(handle))
    throw Error('Start with a letter and use up to 31 letters, numbers, dashes or underscores.')
  const auth = hostedAccount().client.auth
  const credentials = { email: handle + handleDomain, password }
  const { data, error } = create
    ? await auth.signUp({ ...credentials, options: { data: { starter } } })
    : await auth.signInWithPassword(credentials)
  if (error) throw error
  if (!data.session) throw Error('Sign-in did not finish. Please try again.')
}
export async function cloudPassword(password: string) {
  const { client, user } = hostedAccount()
  if (!user?.email) throw Error('Sign in to your account first.')
  if (user.app_metadata.provider === 'google') {
    const { data, error } = await client.auth.getUser()
    const signedAt = Date.parse(data.user?.last_sign_in_at || '')
    if (error || data.user?.id !== user.id || !(Date.now() - signedAt <= 5 * 60_000))
      throw Error('Lock the desktop and sign in with Google again to confirm this change.')
    return
  }
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password })
  if (error || data.user?.id !== user.id) throw Error('Incorrect password. Try again.')
}
export async function signOutHosted() {
  const { client } = hostedAccount()
  // Remove this tab's token even if the host is unreachable during sign-out.
  const { error } = await client.auth.signOut({ scope: 'local' })
  if (error) sessionStorage.removeItem('koritsu.hosted.auth')
  location.reload()
}
