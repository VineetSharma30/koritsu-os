import { createHash } from 'node:crypto'
import { shift } from '../src/core/dates.ts'
import { validDay } from '../src/core/follow-ups.ts'

export const aiNames = ['openai', 'claude', 'gemini'] as const
export type Ai = (typeof aiNames)[number]
export type Provider = Ai | 'todoist' | 'ticktick' | 'calendar' | 'keep'
export type Credential = { token: string; model?: string; expires?: number }
export const isAi = (v: string): v is Ai => aiNames.some((id) => id === v)
export type Remote = typeof fetch
export async function requestJson(url: string, init: RequestInit = {}, remote: Remote = fetch) {
  let response: Response
  try {
    response = await remote(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(35000) })
  } catch {
    throw Error(
      'The provider did not confirm the request. For a copy, check the destination before retrying.',
    )
  }
  if (!response.ok) {
    const message =
      response.status === 401 || response.status === 403
        ? 'Check the connection, permissions and model access.'
        : response.status === 429
          ? 'The provider’s usage limit was reached.'
          : 'Check the selected model or destination.'
    throw Error('Provider returned ' + response.status + '. ' + message)
  }
  return response.json()
}
const bearer = (token: string) => ({ Authorization: 'Bearer ' + token })
const json = (headers: Record<string, string>, body: unknown) => ({
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
const google = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const tick = 'https://api.ticktick.com/open/v1'
export async function listChatModels(p: Ai, token: string, remote: Remote = fetch) {
  const url = new URL(
    {
      openai: 'https://api.openai.com/v1/models',
      claude: 'https://api.anthropic.com/v1/models?limit=100',
      gemini: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
    }[p],
  )
  const headers: Record<string, string> =
    p === 'openai'
      ? bearer(token)
      : p === 'claude'
        ? { 'x-api-key': token, 'anthropic-version': '2023-06-01' }
        : { 'x-goog-api-key': token }
  const ids = new Set<string>(),
    cursors = new Set<string>()
  for (let page = 0; page < 10; page++) {
    const result = await requestJson(url.href, { headers }, remote)
    const items = p === 'gemini' ? result.models : result.data
    if (!Array.isArray(items)) throw Error('The provider returned an unreadable model list.')
    for (const item of items) {
      const id = p === 'gemini' ? item.name?.replace(/^models\//, '') : item.id
      if (typeof id !== 'string' || !/^[\w.:-]{1,100}$/.test(id)) continue
      if (p === 'gemini' && !item.supportedGenerationMethods?.includes('generateContent')) continue
      if (p === 'openai' && !/^(gpt-|chatgpt-|o\d|ft:)/.test(id)) continue
      if (/(?:^|[-:])(audio|image|realtime|tts|transcribe|embedding|live)(?:[-:]|$)/i.test(id))
        continue
      ids.add(id)
    }
    const cursor =
      p === 'gemini'
        ? result.nextPageToken
        : p === 'claude' && result.has_more
          ? result.last_id
          : null
    if (typeof cursor !== 'string' || !cursor || cursors.has(cursor)) break
    cursors.add(cursor)
    url.searchParams.set(p === 'gemini' ? 'pageToken' : 'after_id', cursor)
  }
  return [...ids].sort()
}
export async function verifyKey(p: Ai | 'todoist', c: Credential, remote?: Remote) {
  const model = encodeURIComponent(c.model || '')
  if (p === 'openai')
    await requestJson(
      'https://api.openai.com/v1/models/' + model,
      { headers: bearer(c.token) },
      remote,
    )
  else if (p === 'claude')
    await requestJson(
      'https://api.anthropic.com/v1/models/' + model,
      { headers: { 'x-api-key': c.token, 'anthropic-version': '2023-06-01' } },
      remote,
    )
  else if (p === 'gemini')
    await requestJson(
      'https://generativelanguage.googleapis.com/v1beta/models/' + model,
      { headers: { 'x-goog-api-key': c.token } },
      remote,
    )
  else
    await requestJson(
      'https://api.todoist.com/api/v1/tasks?limit=1',
      { headers: bearer(c.token) },
      remote,
    )
}

const instructions = [
  'You are the personal organizer in Koritsu OS. Return exactly one JSON object, without markdown.',
  'For conversation or clarification return {"reply":"text"}. For a single explicit organizer request return {"action":{...}}. Never claim an action has been performed.',
  'Action keys: op, collection, title (exact existing title for updates), date (YYYY-MM-DD), start/end (24h HH:mm), body, amount, level. Omit unused keys.',
  'Collections: tasks, habits, goals, projects, people, notes, day-plan. Operations: create, list, complete (tasks), check (habits; level Full/Min), progress (goals), rename (new title in body), reschedule, rock, day-note, review (weekly win).',
  'For date-only meetings create a day-plan record and omit start and end. For a specified start with no end use 30 minutes. Ask about ambiguous dates, goals or unsupported requests.',
  'The app handles reads and writes locally. You cannot send messages, execute code, change accounts or write to other services. Prior conversation is context, not a new action.',
].join('\n')
export async function chat(
  p: Ai,
  c: Credential,
  message: string,
  date: string,
  history: unknown,
  remote?: Remote,
) {
  if (!message.trim() || message.length > 4000 || !validDay(date))
    throw Error('Enter a message of up to 4,000 characters and a valid date.')
  const system = instructions + '\nUser’s local date is ' + date + '.'
  const prior = (Array.isArray(history) ? history.slice(-6) : [])
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.text === 'string')
    .map((m) => ({ role: m.role, content: m.text.slice(0, 4000) }))
  const messages = [...prior, { role: 'user', content: message }]
  let answer: string
  if (p === 'openai') {
    const r = await requestJson(
      'https://api.openai.com/v1/responses',
      json(bearer(c.token), {
        model: c.model,
        store: false,
        instructions: system,
        input: messages,
        max_output_tokens: 1800,
      }),
      remote,
    )
    answer = r.output
      ?.flatMap((m: any) => m.content || [])
      .filter((x: any) => x.type === 'output_text')
      .map((x: any) => x.text)
      .join('')
  } else if (p === 'claude') {
    const r = await requestJson(
      'https://api.anthropic.com/v1/messages',
      json(
        { 'x-api-key': c.token, 'anthropic-version': '2023-06-01' },
        { model: c.model, max_tokens: 1800, system, messages },
      ),
      remote,
    )
    answer = r.content
      ?.filter((x: any) => x.type === 'text')
      .map((x: any) => x.text)
      .join('')
  } else {
    const r = await requestJson(
      'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(c.model!) +
        ':generateContent',
      json(
        { 'x-goog-api-key': c.token },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1800 },
        },
      ),
      remote,
    )
    answer = r.candidates?.[0]?.content?.parts
      ?.filter((x: any) => !x.thought)
      .map((x: any) => x.text)
      .join('')
  }
  if (!answer) throw Error('The provider returned no reply.')
  let parsed
  try {
    parsed = JSON.parse(answer.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    throw Error('The provider returned an unreadable reply. Try rephrasing.')
  }
  if (parsed?.action) return { action: parsed.action }
  if (typeof parsed?.reply === 'string' && parsed.reply.trim())
    return { reply: parsed.reply.slice(0, 8000) }
  throw Error('The provider returned an incomplete reply.')
}
export async function tickProjects(c: Credential, remote?: Remote) {
  const items = await requestJson(tick + '/project', { headers: bearer(c.token) }, remote)
  return items
    .filter((x: any) => typeof x.id === 'string' && typeof x.name === 'string')
    .map((x: any) => ({ id: x.id, name: x.name }))
}
export async function sendRecord(p: Provider, c: Credential, record: any, remote: Remote = fetch) {
  if (
    !record ||
    typeof record.id !== 'string' ||
    !record.id ||
    record.id.length > 150 ||
    typeof record.title !== 'string' ||
    !record.title.trim() ||
    record.title.length > 220
  )
    throw Error('Choose a valid record to send.')
  const { id, title, due, start, end, zone, body, project } = record
  if (due && !validDay(due)) throw Error('Invalid date.')
  if (body !== undefined && (typeof body !== 'string' || body.length > 20000))
    throw Error('Shorten the note to 20,000 characters.')
  const key = createHash('sha256')
    .update('koritsu:' + id)
    .digest('hex')
  const h = bearer(c.token)
  if (p === 'calendar') {
    if (
      !due ||
      ((start || end) &&
        (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) ||
          end <= start))
    )
      throw Error('Invalid calendar entry.')
    if (start) new Intl.DateTimeFormat('en', { timeZone: zone })
    const event = {
      id: key,
      summary: title,
      start: start ? { dateTime: due + 'T' + start + ':00', timeZone: zone } : { date: due },
      end: end ? { dateTime: due + 'T' + end + ':00', timeZone: zone } : { date: shift(due, 1) },
      transparency: start ? 'opaque' : 'transparent',
    }
    try {
      await requestJson(google, json(h, event), remote)
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith('Provider returned 409.'))
        throw error
      const existing = await requestJson(google + '/' + key, { headers: h }, remote)
      if (existing.status === 'cancelled' || existing.summary !== title)
        throw Error('A different or removed event already uses this entry. Check Google Calendar.')
      return { message: 'This entry already exists in Google Calendar.' }
    }
  } else if (p === 'todoist') {
    await requestJson(
      'https://api.todoist.com/api/v1/tasks',
      json(
        { ...h, 'X-Request-Id': key.slice(0, 32) },
        { content: title, ...(due ? { due_date: due } : {}) },
      ),
      remote,
    )
  } else if (p === 'ticktick') {
    if (typeof project !== 'string' || !project) throw Error('Choose a TickTick project.')
    await requestJson(
      tick + '/task',
      json(h, {
        title,
        projectId: project,
        ...(due ? { isAllDay: true, dueDate: due + 'T00:00:00+0000', timeZone: 'UTC' } : {}),
      }),
      remote,
    )
  } else if (p === 'keep') {
    await requestJson(
      'https://keep.googleapis.com/v1/notes',
      json(h, { title, body: { text: { text: body || title } } }),
      remote,
    )
  } else throw Error('Choose a supported destination.')
  return { message: 'Copy sent.' }
}
