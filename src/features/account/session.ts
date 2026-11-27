import { DB_KEY, initial } from '../../core/workspace.ts'
import { hosted } from '../../core/account-scope.ts'

const accountKey = 'koritsu.local-account.v1',
  sessionKey = 'koritsu.login.v1'
const usernamePattern = /^[a-z][a-z0-9_-]{0,30}$/
const hex = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
const encode = (s: string) => new TextEncoder().encode(s)
interface LocalAccount {
  username: string
  salt: string
  verifier: string
}
const account = (): LocalAccount | null => JSON.parse(localStorage.getItem(accountKey) || 'null')
export const username = () => hosted ? window.top?.koritsuAccount?.user?.email?.split('@')[0]?.replace(/[^a-zA-Z0-9._-]/g, '') || '' : account()?.username || ''
export const googleUser = () => hosted && window.top?.koritsuAccount?.user?.app_metadata.provider === 'google'
async function secret(password: string, salt: string) {
  if (!globalThis.crypto?.subtle)
    throw Error('Open Koritsu on localhost or HTTPS to use desktop login.')
  const key = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: 600000 },
      key,
      256,
    ),
  )
}
async function verifier(token: string) {
  return hex(await crypto.subtle.digest('SHA-256', encode(token)))
}
export async function createAccount(
  name: string,
  password: string,
  mode: 'demo' | 'empty' = 'demo',
) {
  const user = name.trim().toLowerCase()
  if (!usernamePattern.test(user))
    throw Error('Start with a letter and use up to 31 letters, numbers, dashes or underscores.')
  if (password.length < 8) throw Error('Choose a password with at least 8 characters.')
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))),
    token = await secret(password, salt)
  const saved = { username: user, salt, verifier: await verifier(token) }
  const write = () => {
    if (account()) throw Error('A local profile already exists. Sign in to continue.')
    const fresh = localStorage.getItem(DB_KEY) === null
    try {
      localStorage.setItem(accountKey, JSON.stringify(saved))
      sessionStorage.setItem(sessionKey, token)
      if (fresh) localStorage.setItem(DB_KEY, JSON.stringify(initial(mode)))
    } catch (error) {
      localStorage.removeItem(accountKey)
      sessionStorage.removeItem(sessionKey)
      throw error
    }
    return fresh && mode === 'empty'
  }
  return navigator.locks ? navigator.locks.request(accountKey, write) : write()
}
export async function authenticate(password: string, signIn = false) {
  if (hosted) return (await import('./hosted.ts')).cloudPassword(password)
  const saved = account()
  if (!saved) throw Error('Create your local profile first.')
  const token = await secret(password, saved.salt)
  if ((await verifier(token)) !== saved.verifier) throw Error('Incorrect password. Try again.')
  if (signIn) sessionStorage.setItem(sessionKey, token)
}
export async function signedIn() {
  if (hosted) return !!window.top?.koritsuAccount?.user
  const token = sessionStorage.getItem(sessionKey),
    saved = account()
  return !!(token && saved && (await verifier(token)) === saved.verifier)
}
export function endSession() {
  sessionStorage.removeItem(sessionKey)
}
