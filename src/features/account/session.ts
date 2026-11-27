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
export const username = () => account()?.username || ''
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
export async function createAccount(name: string, password: string) {
  const user = name.trim().toLowerCase()
  if (!usernamePattern.test(user))
    throw Error('Start with a letter and use up to 31 letters, numbers, dashes or underscores.')
  if (password.length < 8) throw Error('Choose a password with at least 8 characters.')
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))),
    token = await secret(password, salt)
  const saved = { username: user, salt, verifier: await verifier(token) }
  const write = () => {
    if (account()) throw Error('A local profile already exists. Sign in to continue.')
    localStorage.setItem(accountKey, JSON.stringify(saved))
    sessionStorage.setItem(sessionKey, token)
  }
  if (navigator.locks) await navigator.locks.request(accountKey, write)
  else write()
}
export async function authenticate(password: string, signIn = false) {
  const saved = account()
  if (!saved) throw Error('Create your local profile first.')
  const token = await secret(password, saved.salt)
  if ((await verifier(token)) !== saved.verifier) throw Error('Incorrect password. Try again.')
  if (signIn) sessionStorage.setItem(sessionKey, token)
}
export async function signedIn() {
  const token = sessionStorage.getItem(sessionKey),
    saved = account()
  return !!(token && saved && (await verifier(token)) === saved.verifier)
}
export function endSession() {
  sessionStorage.removeItem(sessionKey)
}
