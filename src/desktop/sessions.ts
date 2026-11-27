import { accountKey } from '../core/account-scope.ts'
import { appById } from '../core/catalog.ts'

// The first Terminal keeps its original route and saved transcript.
export function terminalNumber(id) {
  if (id === 'terminal') return 1
  const match = /^terminal-([1-9]\d*)$/.exec(id)
  const n = match ? Number(match[1]) : 0
  return Number.isSafeInteger(n) && n > 1 ? n : 0
}
export const windowApp = (id) => (terminalNumber(id) ? appById('terminal') : appById(id))
export const windowLabel = (id) =>
  terminalNumber(id) ? 'Terminal ' + terminalNumber(id) : appById(id)?.label
export function windowUrl(id, view = '') {
  const params = new URLSearchParams()
  if (view) params.set('view', view)
  const n = terminalNumber(id)
  if (n > 1) params.set('session', String(n))
  return '/' + (n ? 'terminal' : id) + (params.size ? '?' + params : '')
}
export function windowFromLocation(url) {
  const app = url.pathname.split('/').filter(Boolean)[0] || ''
  const id = 'terminal-' + new URLSearchParams(url.search).get('session')
  return app === 'terminal' && terminalNumber(id) ? id : appById(app) ? app : ''
}
export const transcriptKey = (id) =>
  id === 'terminal' ? accountKey('koritsu.terminal.v1') : accountKey('koritsu.terminal.v1.') + id
