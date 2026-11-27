import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readItems } from './read-items.ts'
import { chat, isAi, listChatModels, requestJson, sendRecord, tickProjects, verifyKey } from './providers.ts'
import type { Provider, Credential, Remote } from './providers.ts'

type Session = {
  until: number
  keys: Map<Provider, Credential>
  sent: Set<string>
  pending: Set<string>
}
type Grant = {
  id: string
  provider: 'calendar' | 'keep' | 'ticktick'
  until: number
  cookie: string
  origin: string
}
const route = '/api/agent/'
const hour = 3600000
const secret = () => randomBytes(32).toString('hex')
const callback = route + 'callback'
export function createBridge(
  env: Record<string, string | undefined> = process.env,
  remote: Remote = fetch,
) {
  const sessions = new Map<string, Session>(),
    grants = new Map<string, Grant>()
  function sweep() {
    for (const [id, s] of sessions) if (Date.now() > s.until) sessions.delete(id)
    for (const [id, g] of grants) if (Date.now() > g.until) grants.delete(id)
  }
  const timer = setInterval(sweep, 60000)
  timer.unref()
  function config(p: Grant['provider']) {
    const google = p !== 'ticktick'
    return {
      id: env[google ? 'GOOGLE_CLIENT_ID' : 'TICKTICK_CLIENT_ID'],
      secret: env[google ? 'GOOGLE_CLIENT_SECRET' : 'TICKTICK_CLIENT_SECRET'],
      auth: google
        ? 'https://accounts.google.com/o/oauth2/v2/auth'
        : 'https://ticktick.com/oauth/authorize',
      token: google ? 'https://oauth2.googleapis.com/token' : 'https://ticktick.com/oauth/token',
      scope:
        p === 'calendar'
          ? 'https://www.googleapis.com/auth/calendar.events.owned'
          : p === 'keep'
            ? 'https://www.googleapis.com/auth/keep'
            : 'tasks:read tasks:write',
    }
  }
  return async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = (req.url || '').split('?')[0]
    if (!path.startsWith(route)) return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const out = (status: number, data: unknown) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    try {
      const host = req.headers.host || ''
      const origin =
        env.KORITSU_ORIGIN ||
        (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? 'http://' + host : '')
      if (
        !origin ||
        (new URL(origin).protocol !== 'https:' &&
          !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin))
      )
        return out(403, { error: 'Configure the connector service with its public HTTPS origin.' })
      if (path === callback && req.method === 'GET') {
        const url = new URL(req.url!, origin),
          state = url.searchParams.get('state') || '',
          g = grants.get(state)
        if (
          !g ||
          g.until < Date.now() ||
          g.origin !== origin ||
          !(req.headers.cookie || '').split(/;\s*/).includes('koritsu_grant=' + g.cookie)
        )
          return out(400, { error: 'Authorization expired. Start again in Connections.' })
        grants.delete(state)
        res.setHeader(
          'Set-Cookie',
          'koritsu_grant=; Max-Age=0; HttpOnly; SameSite=Lax; Path=' +
            callback +
            (origin.startsWith('https:') ? '; Secure' : ''),
        )
        const session = sessions.get(g.id)
        if (!session || session.until < Date.now()) throw Error('This connection session expired.')
        const code = url.searchParams.get('code')
        if (!code) throw Error('Connection cancelled. Close this tab and return to Koritsu.')
        const c = config(g.provider),
          form = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: origin + callback,
          }),
          headers: Record<string, string> = {}
        if (g.provider === 'ticktick')
          headers.Authorization = 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64')
        else {
          form.set('client_id', c.id!)
          form.set('client_secret', c.secret!)
        }
        const token = await requestJson(c.token, { method: 'POST', headers, body: form }, remote)
        if (typeof token.access_token !== 'string')
          throw Error('The provider did not return a token.')
        session.keys.set(g.provider, {
          token: token.access_token,
          expires: Date.now() + 1000 * (Number(token.expires_in) || 28800),
        })
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(
          '<!doctype html><title>Connected to Koritsu</title><p>Connected. Close this tab and return to Agent Manager.</p>',
        )
        return
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        !req.headers['content-type']?.startsWith('application/json')
      )
        return out(403, { error: 'Open the connector from this Koritsu workspace.' })
      const tab = req.headers['x-koritsu-session']
      if (typeof tab !== 'string' || !/^[a-f0-9]{64}$/.test(tab))
        return out(403, { error: 'Open a connection session first.' })
      let id = tab
      if (env.RENDER || env.SUPABASE_URL) {
        if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
          return out(503, { error: 'Account verification is unavailable.' })
        const authorization = req.headers.authorization
        if (!authorization?.startsWith('Bearer ')) return out(401, { error: 'Sign in to use connections.' })
        const verified = await remote(env.SUPABASE_URL + '/auth/v1/user', {
          headers: { authorization, apikey: env.SUPABASE_PUBLISHABLE_KEY },
          signal: AbortSignal.timeout(12000),
        })
        if (!verified.ok) return out(verified.status >= 500 ? 503 : 401, { error: 'Could not verify this account.' })
        const user = await verified.json()
        if (typeof user.id !== 'string') return out(401, { error: 'Invalid account.' })
        id = user.id + ':' + tab
      }
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        const part = Buffer.from(chunk)
        size += part.length
        if (size > 65536) return out(413, { error: 'Request too large.' })
        chunks.push(part)
      }
      const b = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'),
        op = path.slice(route.length),
        p = b.provider as Provider
      sweep()
      let s = sessions.get(id)
      if (op === 'models' && isAi(p)) {
        if (typeof b.token !== 'string' || !b.token.trim() || b.token.length > 2000)
          throw Error('Enter your provider API key.')
        return out(200, { models: await listChatModels(p, b.token.trim(), remote) })
      }
      if (op === 'status') {
        const active = [...(s?.keys || [])]
          .filter(([, c]) => !c.expires || c.expires > Date.now())
          .map(([provider, c]) => ({ provider, model: c.model }))
        return out(200, {
          active,
          oauth: ['calendar', 'ticktick', 'keep'].filter((k) => {
            const c = config(k as Grant['provider'])
            return c.id && c.secret
          }),
        })
      }
      if (op === 'forget') {
        sessions.delete(id)
        for (const [key, g] of grants) if (g.id === id) grants.delete(key)
        return out(200, {})
      }
      if (!s && (op === 'connect' || op === 'authorize')) {
        if (sessions.size >= 1000) throw Error('Connection service is busy.')
        s = { until: Date.now() + 8 * hour, keys: new Map(), sent: new Set(), pending: new Set() }
        sessions.set(id, s)
      }
      if (!s) throw Error('Connection expired. Reconnect in Agent Manager.')
      if (op === 'disconnect') {
        s.keys.delete(p)
        for (const key of s.sent) if (key.startsWith(p + ':')) s.sent.delete(key)
        for (const [key, g] of grants) if (g.id === id && g.provider === p) grants.delete(key)
        return out(200, {})
      }
      if (op === 'authorize' && (p === 'calendar' || p === 'keep' || p === 'ticktick')) {
        const c = config(p)
        if (!c.id || !c.secret) throw Error('The host must configure this OAuth app first.')
        const state = secret(),
          cookie = secret(),
          url = new URL(c.auth)
        for (const [k, g] of grants) if (g.id === id) grants.delete(k)
        grants.set(state, { provider: p, id, until: Date.now() + 10 * 60000, cookie, origin })
        url.search = new URLSearchParams({
          client_id: c.id,
          response_type: 'code',
          redirect_uri: origin + callback,
          state,
          scope: c.scope,
        }).toString()
        res.setHeader(
          'Set-Cookie',
          'koritsu_grant=' +
            cookie +
            '; HttpOnly; SameSite=Lax; Path=' +
            callback +
            '; Max-Age=600' +
            (origin.startsWith('https:') ? '; Secure' : ''),
        )
        return out(200, { url: url.href })
      }
      if (op === 'connect' && (isAi(p) || p === 'todoist')) {
        if (typeof b.token !== 'string' || !b.token.trim() || b.token.length > 2000)
          throw Error('Enter your provider API key.')
        if (isAi(p) && (typeof b.model !== 'string' || !/^[a-zA-Z0-9._:-]{1,100}$/.test(b.model)))
          throw Error('Enter a valid API model ID.')
        const credential = { token: b.token.trim(), model: isAi(p) ? b.model : undefined }
        await verifyKey(p, credential, remote)
        s.keys.set(p, credential)
        return out(200, {})
      }
      const c = s.keys.get(p)
      if (!c || (c.expires && c.expires < Date.now()))
        throw Error('Reconnect this provider in Connections.')
      if (op === 'chat' && isAi(p))
        return out(200, await chat(p, c, b.message, b.date, b.history, remote))
      if (op === 'projects' && p === 'ticktick')
        return out(200, { projects: await tickProjects(c, remote) })
      if (op === 'read') return out(200, await readItems(p, c, b, remote))
      if (op === 'send') {
        const key = p + ':' + b.record?.id
        if (s.sent.has(key))
          return out(200, { message: 'Already sent during this connection session.' })
        if (s.pending.has(key)) throw Error('This item is already being sent.')
        s.pending.add(key)
        try {
          const result = await sendRecord(p, c, b.record, remote)
          s.sent.add(key)
          return out(200, result)
        } finally {
          s.pending.delete(key)
        }
      }
      return out(404, { error: 'Unknown connection action.' })
    } catch (error) {
      out(400, { error: error instanceof Error ? error.message : 'Connection failed.' })
    }
  }
}
