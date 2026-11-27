import { appById } from '../../core/catalog.ts'
import { today, shift } from '../../core/dates.ts'
import { parsePromise, validDay } from '../../core/follow-ups.ts'
import type { Collection } from '../../core/types.ts'
import { load, updateWorkspace } from '../../core/workspace.ts'
import { esc } from '../../ui/html.ts'
import { icon } from '../../ui/icons.ts'
import { signedIn } from '../account/session.ts'
import { executeAction, interpret, validateAction } from './actions.ts'
import type { Action, Result } from './actions.ts'
import { api, labels, aiIds, historyKey, sessionKey } from './client.ts'
import type { Assistant, Provider, Status } from './client.ts'
import { keepNote } from './import-keep.ts'
import './view.css'

type Line = {
  role: 'user' | 'assistant'
  text: string
  source: Assistant
  action?: Action
  restoreId?: string
  result?: Result
  applied?: boolean
  cloudReply?: boolean
}
const places = ['calendar', 'todoist', 'ticktick', 'keep'] as const
type Destination = (typeof places)[number]
const sourceFor: Record<Destination, Collection> = {
  calendar: 'day-plan',
  todoist: 'tasks',
  ticktick: 'tasks',
  keep: 'notes',
}
const examples = [
  'I have a meeting tomorrow',
  'Add task: pick up groceries tomorrow',
  'Show my habits',
]
const tabs = ['Chat', 'Activity', 'Connections'] as const
const models = { openai: 'gpt-4.1-mini', claude: 'claude-sonnet-4-6', gemini: 'gemini-2.5-flash' }
const keyPages = {
  openai: 'https://platform.openai.com/api-keys',
  claude: 'https://platform.claude.com/settings/keys',
  gemini: 'https://aistudio.google.com/apikey',
  todoist: 'https://app.todoist.com/app/settings/integrations/developer',
}
let tab: (typeof tabs)[number] = 'Chat',
  assistant: Assistant = 'local',
  draft = '',
  notice = '',
  busy = false,
  initialized = false,
  refresh: () => void
let connections: Status = { active: [], oauth: [] },
  online = false,
  autoCalendar = false,
  epoch = 0
let projects: { id: string; name: string }[] = []
function history(): Line[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(historyKey) || '[]')
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}
function save(lines: Line[]) {
  sessionStorage.setItem(historyKey, JSON.stringify(lines.slice(-100)))
}
function append(line: Line) {
  save([...history(), line])
}
const connected = (p: Provider) => connections.active.some((c) => c.provider === p)
function option(v: string, label: string, selected = false) {
  return (
    '<option value="' +
    esc(v) +
    '" ' +
    (selected ? 'selected' : '') +
    '>' +
    esc(label) +
    '</option>'
  )
}
function describe(a: Action) {
  return [
    a.op + ' · ' + appById(a.collection)?.label,
    a.title,
    a.date,
    a.start && a.start + '–' + a.end,
    a.body,
    a.level,
    a.amount ? String(a.amount) : '',
  ]
    .filter(Boolean)
    .join('\n')
}
function transcript(lines: Line[], activity = false) {
  return lines
    .map((m, index) => {
      if (activity && !m.applied) return ''
      const r = m.result,
        app = r?.collection && appById(r.collection)
      return (
        '<article class="agent-line" data-speaker="' +
        m.role +
        '"><strong>' +
        esc(m.role === 'user' ? 'You' : labels[m.source] || 'Assistant') +
        '</strong><p>' +
        esc(m.text) +
        '</p>' +
        (m.action
          ? '<pre>' +
            esc(describe(m.action)) +
            '</pre><div class="agent-buttons"><button class="button primary tiny" data-apply="' +
            index +
            '">Apply to workspace</button><button class="button outline tiny" data-dismiss-proposal="' +
            index +
            '">Dismiss</button></div>'
          : '') +
        (app && r.id
          ? '<button class="button outline tiny" data-record="' +
            esc(r.id) +
            '" data-app-id="' +
            app.id +
            '">Open in ' +
            esc(app.label) +
            '</button>'
          : '') +
        '</article>'
      )
    })
    .join('')
}
function chatView() {
  const lines = history()
  return (
    '<div class="agent-chat"><div class="agent-transcript" role="log" aria-label="Conversation">' +
    (lines.length
      ? transcript(lines)
      : '<div class="agent-welcome">' +
        icon('chat', 28) +
        '<h2>What’s on your mind?</h2><div class="agent-examples">' +
        examples
          .map(
            (s, i) =>
              '<button class="button outline" data-example="' + i + '">' + esc(s) + '</button>',
          )
          .join('') +
        '</div></div>') +
    '</div>' +
    '<form class="agent-composer" id="agent-chat"><label for="agent-message">Message</label><textarea id="agent-message" rows="2" maxlength="4000" required placeholder="Ask about your day or add something…">' +
    esc(draft) +
    '</textarea><div class="agent-composer-tools"><select aria-label="Chat assistant" name="assistant">' +
    option('local', labels.local, assistant === 'local') +
    aiIds
      .filter(connected)
      .map((p) => option(p, labels[p], assistant === p))
      .join('') +
    '</select><button type="submit" class="button primary" ' +
    (busy ? 'disabled' : '') +
    '>' +
    icon('upRight', 15) +
    (busy ? 'Working…' : 'Send') +
    '</button></div><small>' +
    (assistant === 'local'
      ? 'Runs in this browser.'
      : 'Sends this message and recent chat with ' +
        esc(labels[assistant]) +
        ' to its API. Review proposed changes before applying them.') +
    '</small></form></div>'
  )
}
function connectionView() {
  const w = load()
  return (
    '<div class="agent-connections"><section><h2>Chat providers</h2><p>Connect your own API account, then choose the assistant in Chat. API usage is billed by the provider.</p>' +
    aiIds.map((p) => row(p)).join('') +
    '</section>' +
    '<section><h2>Connected apps</h2>' +
    places
      .map((p) => {
        const items = w[sourceFor[p]]
        return (
          row(p) +
          (connected(p)
            ? '<form class="agent-send-record" data-send-to="' +
              p +
              '"><label>Send a copy of<select name="record" required>' +
              option('', 'Choose an item') +
              items
                .map((r) => option(r.id, r.title + ('due' in r && r.due ? ' · ' + r.due : '')))
                .join('') +
              '</select></label>' +
              (p === 'ticktick'
                ? '<label>TickTick project<select name="project" required>' +
                  option('', 'Choose a project') +
                  projects.map((x) => option(x.id, x.name)).join('') +
                  '</select></label>'
                : '') +
              '<button class="button outline" ' +
              (busy ? 'disabled' : '') +
              '>Send copy</button></form>' +
              (p === 'calendar'
                ? '<label class="agent-auto"><input type="checkbox" data-auto-calendar ' +
                  (autoCalendar ? 'checked' : '') +
                  '> Automatically copy new meetings from chat to my primary calendar</label>'
                : '')
            : '')
        )
      })
      .join('') +
    '<details><summary>Import personal Google Keep notes</summary><p>Select text or checklist JSON files from the Keep folder in your Google Takeout export.</p><label class="form-field">Keep notes<input type="file" accept=".json,application/json" multiple id="keep-files"></label></details></section></div>'
  )
}
function row(p: Provider) {
  const ai = aiIds.some((i) => i === p),
    active = connected(p)
  const keyForm = ai || p === 'todoist'
  const available = online && (keyForm || connections.oauth.includes(p))
  const description = {
    openai: 'OpenAI API key',
    claude: 'Anthropic API key',
    gemini: 'Gemini API key',
    todoist: 'List and add tasks',
    ticktick: 'List and add tasks in a project',
    calendar: 'Read your agenda and add Day Plan entries',
    keep: 'Managed Workspace accounts need administrator approval for live notes. Personal accounts can import a Keep export below.',
  }[p]
  return (
    '<details class="agent-connection"><summary><span><b>' +
    esc(labels[p]) +
    '</b><small>' +
    esc(description) +
    '</small></span><span class="agent-status">' +
    (active ? 'Connected' : available ? 'Connect' : 'Setup needed') +
    '</span></summary>' +
    (active
      ? '<button class="button outline" data-disconnect="' +
        p +
        '">Disconnect ' +
        esc(labels[p]) +
        '</button>'
      : !available
        ? '<p>' +
          (online
            ? 'The host must register this OAuth app and configure its client ID and secret.'
            : 'The same-origin connector service is unavailable on this host.') +
          '</p>'
        : keyForm
          ? '<form data-connect="' +
            p +
            '"><label class="form-field">' +
            (ai ? 'API key' : 'Personal API token') +
            '<input type="password" name="token" required autocomplete="off"></label>' +
            (ai
              ? '<label class="form-field">Model ID<input name="model" required value="' +
                esc(models[p]) +
                '"></label><button type="button" class="button outline" data-models>Find models</button>'
              : '') +
            '<button class="button outline">Connect ' +
            esc(labels[p]) +
            '</button><output class="agent-model-status" aria-live="polite"></output></form><a class="agent-key-link" target="_blank" rel="noopener noreferrer" href="' +
            keyPages[p] + '">' + (ai ? 'Get an API key' : 'Find your Todoist API token') + '</a>'
          : '<button class="button outline" data-authorize="' +
            p +
            '">Authorize ' +
            esc(labels[p]) +
            '</button>') +
    '</details>'
  )
}
export function view() {
  const activity = history()
  return (
    '<div class="agent-app"><nav class="settings-nav" aria-label="Agent Manager sections">' +
    tabs
      .map(
        (t) =>
          '<button data-agent-tab="' +
          t +
          '" aria-pressed="' +
          (t === tab) +
          '">' +
          t +
          '</button>',
      )
      .join('') +
    '</nav><p class="agent-notice" role="status">' +
    esc(notice) +
    '</p>' +
    (tab === 'Chat'
      ? chatView()
      : tab === 'Connections'
        ? connectionView()
        : '<section class="agent-activity"><h2>Workspace changes</h2>' +
          (activity.some((m) => m.applied)
            ? transcript(activity, true)
            : '<p>Changes you make through chat will appear here.</p>') +
          '</section>') +
    '</div>'
  )
}
async function refreshStatus() {
  try {
    connections = await api<Status>('status')
    online = true
    if (assistant !== 'local' && !connected(assistant)) assistant = 'local'
    if (!connected('calendar')) autoCalendar = false
    projects = []
    if (connected('ticktick')) {
      try {
        projects = (await api<{ projects: typeof projects }>('projects', { provider: 'ticktick' }))
          .projects
      } catch (e) {
        notice = 'TickTick projects: ' + e.message
      }
    }
  } catch (e) {
    online = false
    connections = { active: [], oauth: [] }
    autoCalendar = false
    assistant = 'local'
    notice = e.message
  }
}
function assertCurrent(version: number) {
  if (version !== epoch) throw Error('This chat was cleared.')
}
async function sendCopy(provider: Destination, id: string, project = '') {
  const r = load()[sourceFor[provider]].find((x) => x.id === id)
  if (!r) throw Error('This item was removed.')
  return api<{ message: string }>('send', {
    provider,
    record: {
      id: r.id,
      title: r.title,
      due: 'due' in r ? r.due : undefined,
      start: 'start' in r ? r.start : undefined,
      end: 'end' in r ? r.end : undefined,
      body: provider === 'keep' ? r.details : undefined,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      project,
    },
  })
}
async function apply(
  a: Action,
  source: Assistant,
  restoreId: string | undefined,
  version: number,
): Promise<Line> {
  if (!(await signedIn())) throw Error('Unlock the desktop to use chat.')
  assertCurrent(version)
  let result: Result
  if (a.op === 'list') result = executeAction(load(), a)
  else
    await updateWorkspace(restoreId, (w) => {
      assertCurrent(version)
      result = executeAction(w, a)
    })
  let text = result.text
  if (autoCalendar && a.op === 'create' && a.collection === 'day-plan' && result.id) {
    try {
      text += ' Google Calendar: ' + (await sendCopy('calendar', result.id)).message
    } catch (e) {
      text += ' Saved locally. Google Calendar: ' + e.message
    }
  }
  return { role: 'assistant', source, text, result, applied: a.op !== 'list' }
}
async function connectedQuery(message: string): Promise<string | undefined> {
  const m =
    /^(?:show|list|what(?:'s|’s| is| are))\s+(?:on\s+)?(?:my\s+)?(google calendar|todoist|ticktick|google keep)\b(.*?)[?.!]?$/i.exec(
      message.trim(),
    )
  if (!m) return
  const provider = (
    {
      'google calendar': 'calendar',
      todoist: 'todoist',
      ticktick: 'ticktick',
      'google keep': 'keep',
    } as const
  )[m[1].toLowerCase()] as Destination
  if (!connected(provider)) throw Error('Connect ' + labels[provider] + ' in Connections first.')
  const args: Record<string, string> = { provider }
  let label = labels[provider] as string
  if (provider === 'calendar') {
    const suffix = m[2]
      .trim()
      .replace(/^(?:events|agenda)\b/i, '')
      .trim()
    const parsed = parsePromise('day ' + suffix),
      when = suffix ? parsed.due : today()
    if (suffix && (!validDay(when) || parsed.title !== 'day'))
      throw Error('Choose one day, such as “Show my Google Calendar tomorrow”.')
    args.from = new Date(when + 'T00:00:00').toISOString()
    args.to = new Date(shift(when, 1) + 'T00:00:00').toISOString()
    args.zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    label += ' · ' + when
  } else if (provider === 'ticktick') {
    const name = m[2].trim().replace(/^(?:tasks\b)?\s*(?:in\s+)?/i, '')
    const matches = name
      ? projects.filter((p) => p.name.toLowerCase() === name.toLowerCase())
      : projects
    if (matches.length !== 1)
      throw Error(
        projects.length
          ? 'Name the project, for example “Show my TickTick tasks in ' +
              projects[0].name +
              '”. Available: ' +
              projects.map((x) => x.name).join(', ')
          : 'There are no accessible TickTick projects.',
      )
    args.project = matches[0].id
    label += ' · ' + matches[0].name
  } else if (!/^\s*(?:tasks|notes)?\s*$/i.test(m[2]))
    throw Error('Try “Show my ' + labels[provider] + '”.')
  const result = await api<{ lines: string[]; more: boolean }>('read', args)
  return (
    label +
    '\n' +
    (result.lines.map((s) => '• ' + s).join('\n') || 'No items found.') +
    (result.more ? '\nShowing the first 30.' : '')
  )
}
async function sendMessage() {
  const message = draft.trim(),
    source = assistant
  if (!message || busy) return
  const version = epoch,
    restoreId = load().restoreId
  const prior = history()
    .filter((m) => m.source === source && (m.role === 'user' || m.cloudReply))
    .slice(-6)
    .map((m) => ({ role: m.role, text: m.text }))
  append({ role: 'user', source, text: message })
  draft = ''
  busy = true
  notice = ''
  refresh()
  try {
    let reply: Line
    const fromApp = await connectedQuery(message)
    if (fromApp !== undefined) reply = { role: 'assistant', source: 'local', text: fromApp }
    else if (source === 'local') {
      const a = interpret(message)
      reply = a
        ? await apply(a, source, restoreId, version)
        : {
            role: 'assistant',
            source,
            text: 'Try “Add note: …”, “Add habit …”, “Complete task …”, “Log habit … Min”, “Show my tasks”, or describe a meeting. Connect an AI provider for open-ended chat.',
          }
    } else {
      const r = await api<{ reply?: string; action?: Action }>('chat', {
        provider: source,
        message,
        history: prior,
        date: today(),
      })
      assertCurrent(version)
      if (r.action) {
        const a = validateAction(r.action)
        reply =
          a.op === 'list'
            ? await apply(a, source, restoreId, version)
            : { role: 'assistant', source, text: 'Apply this change?', action: a, restoreId }
      } else reply = { role: 'assistant', source, text: r.reply, cloudReply: true }
    }
    assertCurrent(version)
    append(reply)
  } catch (e) {
    if (version === epoch) append({ role: 'assistant', source, text: e.message })
  } finally {
    busy = false
    refresh()
    const log = document.querySelector('.agent-transcript')
    if (log) log.scrollTop = log.scrollHeight
    document.querySelector<HTMLElement>('#agent-message')?.focus()
  }
}
export function bind(root: HTMLElement, render: () => void) {
  refresh = render
  async function run(work: () => Promise<void>) {
    if (busy) return
    busy = true
    notice = ''
    try {
      await work()
    } catch (e) {
      notice = e.message
    } finally {
      busy = false
      render()
    }
  }
  if (!initialized) {
    initialized = true
    // Local chat does not require a network request. Restore connections when the tab already has a session.
    if (sessionStorage.getItem(sessionKey)) void refreshStatus().then(render)
    window.addEventListener('storage', (e) => {
      if (e.storageArea === sessionStorage && e.key === historyKey) {
        epoch++
        draft = ''
        render()
      }
      if (e.storageArea === sessionStorage && e.key === sessionKey && !e.newValue) {
        assistant = 'local'
        autoCalendar = false
        connections = { active: [], oauth: [] }
        render()
      }
    })
  }
  root.querySelectorAll<HTMLButtonElement>('[data-agent-tab]').forEach(
    (el) =>
      (el.onclick = () => {
        tab = el.dataset.agentTab as typeof tab
        notice = ''
        render()
        if (tab === 'Connections') void refreshStatus().then(render)
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-example]').forEach(
    (el) =>
      (el.onclick = () => {
        draft = examples[Number(el.dataset.example)]
        render()
        root.querySelector<HTMLElement>('#agent-message')?.focus()
      }),
  )
  const chatForm = root.querySelector<HTMLFormElement>('#agent-chat')
  if (chatForm) {
    const box = chatForm.querySelector('textarea'),
      select = chatForm.querySelector('select')
    box.oninput = () => {
      draft = box.value
    }
    box.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        chatForm.requestSubmit()
      }
    }
    select.onchange = () => {
      assistant = select.value as Assistant
      render()
    }
    chatForm.onsubmit = (e) => {
      e.preventDefault()
      void sendMessage()
    }
  }
  root.querySelectorAll<HTMLButtonElement>('[data-apply],[data-dismiss-proposal]').forEach(
    (el) =>
      (el.onclick = () =>
        void run(async () => {
          const lines = history(),
            i = Number(el.dataset.apply || el.dataset.dismissProposal),
            line = lines[i],
            version = epoch
          if (!line?.action) return
          lines[i] =
            el.dataset.apply !== undefined
              ? await apply(line.action, line.source, line.restoreId, version)
              : { role: 'assistant', source: line.source, text: 'Change dismissed.' }
          assertCurrent(version)
          save(lines)
        })),
  )
  root
    .querySelectorAll<HTMLButtonElement>('[data-record]')
    .forEach(
      (el) =>
        (el.onclick = () =>
          parent.postMessage(
            { type: 'koritsu-open-record', app: el.dataset.appId, id: el.dataset.record },
            location.origin,
          )),
    )
  root.querySelectorAll<HTMLButtonElement>('[data-models]').forEach((button) => {
    const form = button.form!
    const token = form.querySelector<HTMLInputElement>('[name=token]')!
    const input = form.querySelector<HTMLInputElement>('[name=model]')!
    const status = form.querySelector<HTMLOutputElement>('output')!
    function manual() {
      form.querySelector('select[name=model]')?.replaceWith(input)
      status.textContent = ''
    }
    token.addEventListener('input', manual)
    button.onclick = async () => {
      if (!token.reportValidity()) return
      const key = token.value
      button.disabled = true
      status.textContent = 'Checking available models…'
      try {
        const result = await api<{ models: string[] }>('models', { provider: form.dataset.connect, token: key })
        if (!form.isConnected || key !== token.value) return
        manual()
        if (!result.models.length) {
          status.textContent = 'No chat models were listed. Enter a model ID from your provider.'
          return
        }
        const select = document.createElement('select')
        select.name = 'model'
        select.required = true
        select.add(new Option('Choose a model', ''))
        for (const model of result.models) select.add(new Option(model, model))
        select.add(new Option('Enter a model ID…', 'custom'))
        select.value = result.models.includes(input.value) ? input.value : ''
        select.onchange = () => { if (select.value === 'custom') { manual(); input.focus() } }
        input.replaceWith(select)
        status.textContent = 'Choose a model, then connect.'
        select.focus()
      } catch (e) {
        if (form.isConnected && key === token.value) status.textContent = e.message
      } finally { button.disabled = false }
    }
  })
  root.querySelectorAll<HTMLFormElement>('[data-connect]').forEach(
    (form) =>
      (form.onsubmit = (e) => {
        e.preventDefault()
        void run(async () => {
          const fields = new FormData(form)
          form.reset()
          await api('connect', {
            provider: form.dataset.connect,
            token: fields.get('token'),
            model: fields.get('model'),
          })
          await refreshStatus()
          notice = 'Connected ' + labels[form.dataset.connect] + '.'
        })
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-disconnect]').forEach(
    (el) =>
      (el.onclick = () =>
        void run(async () => {
          await api('disconnect', { provider: el.dataset.disconnect })
          await refreshStatus()
          notice = 'Disconnected.'
        })),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-authorize]').forEach(
    (el) =>
      (el.onclick = () => {
        if (busy) return
        const popup = window.open('about:blank', '_blank', 'popup,width=540,height=680')
        if (!popup) {
          notice = 'Allow a pop-up for provider authorization.'
          render()
          return
        }
        popup.opener = null
        void run(async () => {
          try {
            const response = await api<{ url: string }>('authorize', {
              provider: el.dataset.authorize,
            })
            popup.location.replace(response.url)
            notice = 'Finish authorization and close the provider window.'
            const timer = setInterval(() => {
              if (popup.closed) {
                clearInterval(timer)
                void refreshStatus().then(() => {
                  notice = connected(el.dataset.authorize as Provider)
                    ? 'Connected.'
                    : 'Authorization was not completed.'
                  render()
                })
              }
            }, 800)
            window.addEventListener('pagehide', () => clearInterval(timer), { once: true })
          } catch (e) {
            popup.close()
            throw e
          }
        })
      }),
  )
  root.querySelectorAll<HTMLFormElement>('[data-send-to]').forEach(
    (form) =>
      (form.onsubmit = (e) => {
        e.preventDefault()
        void run(async () => {
          const f = new FormData(form)
          notice = (
            await sendCopy(
              form.dataset.sendTo as Destination,
              String(f.get('record')),
              String(f.get('project') || ''),
            )
          ).message
        })
      }),
  )
  const auto = root.querySelector<HTMLInputElement>('[data-auto-calendar]')
  if (auto)
    auto.onchange = () => {
      autoCalendar = auto.checked
    }
  const files = root.querySelector<HTMLInputElement>('#keep-files')
  if (files)
    files.onchange = () =>
      void run(async () => {
        const batch = [...files.files]
        if (!batch.length) return
        if (
          batch.length > 100 ||
          batch.some((f) => f.size > 1024 * 1024) ||
          batch.reduce((n, f) => n + f.size, 0) > 5 * 1024 * 1024
        )
          throw Error('Choose up to 100 notes, 1 MB per file and 5 MB in total.')
        const restoreId = load().restoreId,
          notes = await Promise.all(
            batch.map(async (f) => {
              try {
                return await keepNote(JSON.parse(await f.text()))
              } catch (e) {
                throw Error(f.name + ' · ' + e.message)
              }
            }),
          )
        let count = 0
        await updateWorkspace(restoreId, (w) => {
          const ids = new Set(w.notes.map((n) => n.id))
          for (const n of notes)
            if (!ids.has(n.id)) {
              ids.add(n.id)
              w.notes.unshift(n)
              count++
            }
        })
        notice = 'Imported ' + count + ' notes. ' + (notes.length - count) + ' already existed.'
      })
}
