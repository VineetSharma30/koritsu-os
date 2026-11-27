import { accountKey, hosted } from '../../core/account-scope.ts'
export const labels = {
  local: 'Koritsu local',
  openai: 'ChatGPT (OpenAI API)',
  claude: 'Claude',
  gemini: 'Google Gemini',
  todoist: 'Todoist',
  ticktick: 'TickTick',
  calendar: 'Google Calendar',
  keep: 'Google Keep',
} as const
export type Provider = Exclude<keyof typeof labels, 'local'>
export type Assistant = 'local' | 'openai' | 'claude' | 'gemini'
export const aiIds = ['openai', 'claude', 'gemini'] as const
export const historyKey = accountKey('koritsu.agent.chat.v1'),
  sessionKey = accountKey('koritsu.agent.connection.v1')
export interface Status {
  active: { provider: Provider; model?: string }[]
  oauth: Provider[]
}
export async function api<T = Record<string, unknown>>(
  operation: string,
  body: object = {},
): Promise<T> {
  let key = sessionStorage.getItem(sessionKey)
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    sessionStorage.setItem(sessionKey, key)
  }
  let response: Response
  const headers: Record<string,string> = { 'Content-Type': 'application/json', 'X-Koritsu-Session': key }
  if (hosted) {
    const { hostedAccount } = await import('../account/hosted.ts')
    const { data: { session } } = await hostedAccount().client.auth.getSession()
    if (!session) throw Error('Sign in to use online connections.')
    headers.Authorization = 'Bearer ' + session.access_token
  }
  try {
    response = await fetch('/api/agent/' + operation, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    })
  } catch {
    throw Error('The connection service is unreachable. Local chat is available.')
  }
  if (!response.headers.get('Content-Type')?.includes('application/json'))
    throw Error(
      'This host serves the local workspace only. Start the Koritsu connector service to use online providers.',
    )
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Connection failed.')
  return result
}
export async function forgetConnections() {
  if (sessionStorage.getItem(sessionKey)) await api('forget')
  sessionStorage.removeItem(sessionKey)
}
