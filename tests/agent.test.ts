import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { workspace } from './fixtures.ts'
import { executeAction, interpret, validateAction } from '../src/features/agent/actions.ts'
import { keepNote } from '../src/features/agent/import-keep.ts'
import { saveEditedRecord, freeSlot } from '../src/core/planning.ts'
import { createBridge } from '../server/bridge.ts'
import { sendRecord, chat, listChatModels } from '../server/providers.ts'
import { readItems } from '../server/read-items.ts'

test('model lookup uses the selected provider, follows pagination and excludes non-chat suggestions', async () => {
  const openai = await listChatModels('openai', 'fixture', async (url, init) => {
    assert.equal(String(url), 'https://api.openai.com/v1/models')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fixture')
    return Response.json({
      data: ['gpt-4.1-mini', 'gpt-image-1', 'text-embedding-3-small'].map((id) => ({ id })),
    })
  })
  assert.deepEqual(openai, ['gpt-4.1-mini'])
  const claude = await listChatModels('claude', 'fixture', async (url, init) => {
    const endpoint = new URL(String(url))
    assert.equal(endpoint.hostname, 'api.anthropic.com')
    assert.equal(new Headers(init?.headers).get('x-api-key'), 'fixture')
    return Response.json(
      endpoint.searchParams.has('after_id')
        ? { data: [{ id: 'claude-b' }], has_more: false }
        : { data: [{ id: 'claude-a' }], has_more: true, last_id: 'claude-a' },
    )
  })
  assert.deepEqual(claude, ['claude-a', 'claude-b'])
  const gemini = await listChatModels('gemini', 'fixture', async (url, init) => {
    const endpoint = new URL(String(url))
    assert.equal(endpoint.hostname, 'generativelanguage.googleapis.com')
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'), 'fixture')
    return Response.json(
      endpoint.searchParams.has('pageToken')
        ? { models: [{ name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] }
        : {
            models: [
              { name: 'models/gemini-flash', supportedGenerationMethods: ['generateContent'] },
            ],
            nextPageToken: 'more',
          },
    )
  })
  assert.deepEqual(gemini, ['gemini-flash'])
  await assert.rejects(
    listChatModels('gemini', 'bad', async () => new Response('', { status: 403 })),
    /403/,
  )
})

test('date-only and timed meetings share Day Plan with collision checks and editable dates', () => {
  const w = workspace(),
    day = '2026-12-31'
  const act = (s: string) => executeAction(w, interpret(s, day)!, day)
  const first = act('I have a meeting tomorrow')
  assert.equal(w['day-plan'][0].due, '2027-01-01')
  assert.equal(w['day-plan'][0].start, '')
  assert.equal(act('I have a meeting tomorrow').id, first.id)
  act('I have a team meeting tomorrow at 3pm for 45 minutes')
  assert.equal(w['day-plan'][0].start, '15:00')
  assert.equal(w['day-plan'][0].end, '15:45')
  assert.throws(() => act('Book a call tomorrow from 3:15pm to 4pm'), /overlap/)
  assert.equal(freeSlot(w['day-plan'], '2027-01-01', '09:00', 30)?.start, '09:00')
  const item = w['day-plan'].find((b) => b.id === first.id)!
  saveEditedRecord(w, {
    kind: 'day-plan',
    base: { ...item },
    existing: true,
    fields: { title: 'Family meeting' },
  })
  assert.equal(item.title, 'Family meeting')
  assert.throws(() => act('I have a meeting 2026-02-31'), /valid/)
  assert.equal(interpret('Cancel my meeting tomorrow', day), undefined)
  assert.equal(interpret('I might have a meeting tomorrow', day), undefined)
  assert.equal(w['day-plan'].length, 2)
})
test('chat creates and updates organizer records and validates AI actions', () => {
  const w = workspace(),
    d = '2026-01-01',
    act = (s: string) => executeAction(w, interpret(s, d)!, d)
  act('Add task: shop tomorrow')
  assert.equal(w.tasks[0].title, 'shop')
  assert.equal(w.tasks[0].due, '2026-01-02')
  act('Complete task shop')
  assert.equal(w.tasks[0].done, true)
  act('Add habit walk')
  act('Log habit walk Min')
  assert.deepEqual(w.habits[0].minDays, [d])
  act('Start project garden')
  act('rename project garden to orchard')
  assert.equal(w.projects[0].title, 'orchard')
  act('add goal Books')
  act('advance goal Books by 2')
  assert.equal(w.goals[0].current, 2)
  act('Big rock: Teach')
  act('day note: slept well')
  act('weekly review: exercised')
  assert.match(act('show my tasks').text, /shop/)
  assert(w.dailyPlans?.[d].notes.includes('slept well'))
  assert.equal(w.dailyPlans?.[d].rocks.length, 1)
  assert.throws(() => validateAction({ op: 'shell', collection: 'notes', title: 'run' }))
})
test('Google Takeout import keeps checklists and identifies a repeated file', async () => {
  const json = {
    title: 'Groceries',
    listContent: [{ text: 'Bread', isChecked: true }, { text: 'Milk' }],
    createdTimestampUsec: 11,
  }
  const note = await keepNote(json)
  assert.equal(note.details, '☑ Bread\n☐ Milk')
  assert.equal((await keepNote(json)).id, note.id)
  await assert.rejects(keepNote({ title: 'Not an export' }))
})
test('calendar, task and note adapters send only destination fields', async () => {
  const calls: { url: string; body: any }[] = []
  const remote: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
    return Response.json({ id: 'remote' })
  }
  const c = { token: 'fixture-token' },
    r = {
      id: 'abc',
      title: 'Meeting',
      due: '2027-01-01',
      start: '',
      end: '',
      body: 'private',
      zone: 'Asia/Kolkata',
    }
  await sendRecord('calendar', c, r, remote)
  assert.deepEqual(calls[0].body.end, { date: '2027-01-02' })
  assert(!('body' in calls[0].body))
  await sendRecord('calendar', c, { ...r, start: '09:00', end: '09:30' }, remote)
  assert.equal(calls[1].body.start.timeZone, 'Asia/Kolkata')
  assert.equal(calls[1].body.id, calls[0].body.id)
  await sendRecord('todoist', c, r, remote)
  assert.deepEqual(calls[2].body, { content: 'Meeting', due_date: r.due })
  await sendRecord('ticktick', c, { ...r, project: 'p1' }, remote)
  assert.equal(calls[3].body.projectId, 'p1')
  await sendRecord('keep', c, r, remote)
  assert.deepEqual(calls[4].body, { title: 'Meeting', body: { text: { text: 'private' } } })
})
test('each AI adapter parses the same proposal and handles provider failures', async () => {
  const response = JSON.stringify({
    action: { op: 'create', collection: 'notes', title: 'Meeting' },
  })
  for (const provider of ['openai', 'claude', 'gemini'] as const) {
    const remote: typeof fetch = async () =>
      Response.json(
        {
          openai: { output: [{ content: [{ type: 'output_text', text: response }] }] },
          claude: { content: [{ type: 'text', text: response }] },
          gemini: { candidates: [{ content: { parts: [{ text: response }] } }] },
        }[provider],
      )
    const c = { token: 'fixture', model: 'test-model' }
    const answer = await chat(provider, c, 'Add a note', '2026-11-27', [], remote)
    assert.equal(validateAction(answer.action).collection, 'notes')
    await assert.rejects(
      chat(provider, c, 'Hello', '2026-11-27', [], async () => new Response('', { status: 401 })),
      /401/,
    )
  }
})
test('external read operations return a bounded list without passing private note bodies into chat', async () => {
  const credential = { token: 'test' },
    remote =
      (data: unknown): typeof fetch =>
      async () =>
        Response.json(data)
  assert.deepEqual(
    await readItems(
      'todoist',
      credential,
      {},
      remote({ results: [{ content: 'Read' }], next_cursor: 'next' }),
    ),
    { lines: ['Read'], more: true },
  )
  assert.deepEqual(
    await readItems(
      'ticktick',
      credential,
      { project: 'study' },
      remote({
        tasks: [
          { title: 'Read', status: 0 },
          { title: 'Done', status: 2 },
        ],
      }),
    ),
    { lines: ['Read'], more: false },
  )
  assert.deepEqual(
    await readItems(
      'keep',
      credential,
      {},
      remote({ notes: [{ title: 'List', body: { text: 'private' } }] }),
    ),
    { lines: ['List'], more: false },
  )
  assert.deepEqual(
    await readItems(
      'calendar',
      credential,
      { from: '2026-11-27T00:00:00Z', to: '2026-11-28T00:00:00Z', zone: 'Asia/Kolkata' },
      remote({ items: [{ summary: 'Day off', start: { date: '2026-11-27' } }] }),
    ),
    { lines: ['All day · Day off'], more: false },
  )
})
test('connections isolate sessions, reject reused grants and require the local OAuth browser binding', async (t) => {
  let exchanged = 0
  const env: Record<string, string> = { GOOGLE_CLIENT_ID: 'fixture', GOOGLE_CLIENT_SECRET: 'test' }
  const bridge = createBridge(env, async (url) => {
    if (String(url).includes('oauth2.googleapis.com/token')) {
      exchanged++
      return Response.json({ access_token: 'example' })
    }
    return Response.json({ results: [] })
  })
  const server = createServer((req, res) => {
    void bridge(req, res, () => {
      res.writeHead(404)
      res.end()
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const addr = server.address() as { port: number }
  const origin = 'http://127.0.0.1:' + addr.port
  const post = (path: string, body = {}, session = '1'.repeat(64), originHeader = origin) =>
    fetch(origin + '/api/agent/' + path, {
      method: 'POST',
      headers: {
        origin: originHeader,
        'Content-Type': 'application/json',
        'x-koritsu-session': session,
      },
      body: JSON.stringify(body),
    })
  assert.equal(
    (
      await post(
        'connect',
        { provider: 'todoist', token: 'fixture' },
        '1'.repeat(64),
        'https://elsewhere.invalid',
      )
    ).status,
    403,
  )
  assert.equal((await post('connect', { provider: 'todoist', token: 'fixture' })).status, 200)
  assert.equal((await (await post('status')).json()).active.length, 1)
  assert.equal((await (await post('status', {}, '2'.repeat(64))).json()).active.length, 0)
  const auth = await post('authorize', { provider: 'calendar' }),
    cookie = auth.headers.get('set-cookie')!.split(';')[0]
  const url = new URL((await auth.json()).url),
    cb =
      url.searchParams.get('redirect_uri') + '?state=' + url.searchParams.get('state') + '&code=ok'
  assert.equal((await fetch(cb)).status, 400)
  assert.equal(exchanged, 0)
  assert.equal((await fetch(cb, { headers: { cookie } })).status, 200)
  assert.equal((await fetch(cb, { headers: { cookie } })).status, 400)
  assert.equal(exchanged, 1)
  await post('forget')
  assert.equal((await (await post('status')).json()).active.length, 0)
})
