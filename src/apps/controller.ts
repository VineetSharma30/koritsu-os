import type { TerminalSession } from '../features/terminal/types.ts'
import '../styles/workspace.css'
import { isCollection } from '../core/catalog.ts'
import { changeFollowUp, snoozeFollowUp } from '../core/follow-ups.ts'
import type { EditorForm, PlanForm, FieldValue } from './editor-types.ts'

import '../styles/apps.css'
import { today, shift, weekStart } from '../core/dates.ts'
import { appById, themes } from '../core/catalog.ts'
import { load, save, DB_KEY, updateWorkspace } from '../core/workspace.ts'
import { esc } from '../ui/html.ts'
import { defaults, habitLevel, setHabitLevel, recordContact } from '../core/records.ts'
import {
  scheduleTask,
  saveEditedRecord,
  dayPlan,
  saveDayContext,
  saveRock,
  carryRocks,
  energyLevels,
} from '../core/planning.ts'
import { icon } from '../ui/icons.ts'
import { pageHead, dashboard } from './overview.ts'
import { collection, collectionBody, reviewView, fullTerminal } from './views.ts'
import { itemForm } from './forms.ts'

import { applySetting, profile, validateSetting } from '../features/account/profile.ts'
import { confirmSetting } from '../features/account/login.ts'
import { matchShortcut } from '../desktop/shortcuts.ts'
import { transcriptKey, windowFromLocation } from '../desktop/sessions.ts'
import {
  effectiveTheme,
  wallpaperKey,
  matchKey,
  setMatching,
} from '../features/appearance/picker.ts'
import {
  reviewFields,
  draftPrefix,
  writeDraft,
  clearSavedDraft,
  draftStatus,
} from '../features/review/drafts.ts'

const shell = document.querySelector<HTMLElement>('#shell'),
  overlay = document.querySelector<HTMLElement>('#overlay')
let data = load(),
  route = readRoute(),
  lastOpener,
  toastTimer,
  persisted = true,
  currentDay = today()
const terminal =
  route === 'terminal' || route === 'today'
    ? await import('../features/terminal/index.ts')
    : undefined
const settings = route === 'settings' ? await import('../features/settings/view.ts') : undefined
const agent = route === 'agent' ? await import('../features/agent/view.ts') : undefined
let writeVersion = 0,
  pendingWrites = 0
const state = {
  filter: 'All',
  query: '',
  date: today(),
  week: weekStart(today()),
  noteId: '',
  settings: 'workspace',
  commandQuery: '',
}
const windowId = windowFromLocation(location)
const sessionKey = transcriptKey(windowId)
let session: TerminalSession = { lines: [], hiddenLines: 0, input: '' },
  historyIndex = -1,
  draft = ''
try {
  const saved = JSON.parse(sessionStorage.getItem(sessionKey))
  if (Array.isArray(saved?.lines)) session = { ...session, ...saved }
} catch {}
function readRoute() {
  return location.pathname.split('/').filter(Boolean)[0] || 'today'
}
function notify(text) {
  const toast = document.getElementById('toast')
  toast.textContent = text
  toast.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3400)
}
function commit() {
  const version = ++writeVersion
  pendingWrites++
  const snapshot = structuredClone(data)
  return save(snapshot)
    .then((saved) => {
      if (
        version === writeVersion &&
        saved !== snapshot &&
        JSON.stringify(saved) !== JSON.stringify(data)
      ) {
        data = saved
        render()
      }
      persisted = true
      return true
    })
    .catch(() => {
      persisted = false
      report('')
      return false
    })
    .finally(() => pendingWrites--)
}
function report(text) {
  notify(persisted ? text : 'Browser storage is unavailable. Changes last for this session.')
}
function rememberTerminal() {
  try {
    sessionStorage.setItem(sessionKey, JSON.stringify(session))
  } catch {}
}
function render() {
  document.documentElement.dataset.theme = effectiveTheme(data.theme)
  const active = document.activeElement
  const reflection =
    active instanceof HTMLTextAreaElement &&
    active.matches('#review-form textarea') &&
    active.form.dataset.week === state.week
      ? {
          field: active.name,
          start: active.selectionStart,
          end: active.selectionEnd,
          direction: active.selectionDirection,
        }
      : null
  const oldInput = document.querySelector<HTMLInputElement>('#term-input'),
    hadFocus = oldInput && document.activeElement === oldInput
  const selection: [number, number, 'forward' | 'backward' | 'none'] = hadFocus
    ? [oldInput.selectionStart, oldInput.selectionEnd, oldInput.selectionDirection]
    : null
  const app = appById(route)
  document.title = (app?.label || 'Page not found') + ' · Koritsu OS'
  document.body.classList.toggle('shell-terminal', route === 'terminal')
  document.body.dataset.app = app?.id || ''
  let body
  if (!app)
    body = '<h1>App not found</h1><a href="/today" class="button outline">Return to overview</a>'
  else if (route === 'terminal') body = fullTerminal(data, session)
  else {
    const content =
      route === 'today'
        ? dashboard(data, session)
        : route === 'review'
          ? reviewView(data, state.week)
          : route === 'settings'
            ? settings.settingsView(state.settings, state.commandQuery, data)
            : agent ? agent.view() : collection(route, data, state)
    body = pageHead(route, data, state.date) + content
  }
  shell.innerHTML = `<main id="workspace" class="workspace ${route === 'today' ? 'home-page' : 'inner-page'}">${body}</main>`
  if (agent) agent.bind(shell, render)
  if (route === 'settings' && state.settings === 'privacy') settings.bindPrivacy(shell, notify)
  if (reflection) {
    const field = document.querySelector<HTMLFormElement>('#review-form').elements[reflection.field]
    field.focus({ preventScroll: true })
    field.setSelectionRange(reflection.start, reflection.end, reflection.direction)
  }

  const input = document.querySelector<HTMLInputElement>('#term-input')
  if (input) {
    input.value = session.input
    input.classList.toggle('filled', !!session.input)
    terminal.bindSuggestions(input, session.lines)
    if (hadFocus) {
      input.focus({ preventScroll: true })
      input.setSelectionRange(...selection)
    }
  }
  const scroller = document.querySelector('.terminal-scroll')
  if (scroller && session.lines.length > session.hiddenLines)
    scroller.scrollTop = scroller.scrollHeight
}
function navigate(id) {
  if (!appById(id)) return
  dismiss(false)
  parent.postMessage({ type: 'koritsu-open', id }, location.origin)
}
function renderCollection() {
  const target = document.getElementById('collection-body')
  if (target) target.innerHTML = collectionBody(route, data, state)
}
function dismiss(focus = true) {
  if (!overlay.firstChild) return
  const pending = overlay.querySelector<EditorForm>('#item-form')?.editState?.terminalLine
  if (pending) {
    pending.text = 'Block creation cancelled.'
    rememberTerminal()
    render()
  }
  const dlg = overlay.querySelector('dialog')
  if (dlg?.open) dlg.close()
  overlay.replaceChildren()
  document.body.classList.remove('dialog-open')
  if (focus && lastOpener?.isConnected) lastOpener.focus()
}
function openDialog(title, body, ico, extra = '') {
  if (!overlay.firstChild) lastOpener = document.activeElement
  dismiss(false)
  overlay.innerHTML = `<dialog class="modal ${extra}" aria-labelledby="dialog-title"><div class="dialog-head"><span class="panel-icon">${icon(ico, 18)}</span><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-button" aria-label="Close dialog" data-action="dismiss">${icon('x', 18)}</button></div>${body}</dialog>`
  const dlg = overlay.querySelector('dialog')
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss()
  })
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) {
      const b = dlg.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        dismiss()
    }
  })
  document.body.classList.add('dialog-open')
  dlg.showModal()
  const first = dlg.querySelector<HTMLElement>(
    '[name="title"], [data-action="follow-next-week"], .theme-option.selected, .launcher-grid a',
  )
  if (first) first.focus()
}
function openItem(
  kind: string,
  id?: string,
  status?: string,
  prefill: Record<string, string> = {},
) {
  const app = appById(kind)
  const existing = id ? data[kind]?.find((x) => x.id === id) : null
  if (!isCollection(kind) || (id && !existing)) return
  const record = existing || { ...defaults(kind), ...prefill }
  if (!existing && kind === 'day-plan' && !prefill.due) record.due = state.date
  if (!existing && kind === 'projects' && status) record.status = status
  openDialog(
    (existing ? 'Edit ' : 'New ') + app.singular,
    itemForm(kind, record, !!existing),
    app.icon,
  )
  const form = overlay.querySelector<EditorForm>('#item-form')
  form.editState = { kind, existing: !!existing, base: { ...record }, restoreId: data.restoreId }
}
function followUp(person, justContacted = false) {
  const next = shift(today(), person.cadence || 7)
  openDialog(
    'Set next follow-up',
    `<form id="follow-up-form" data-id="${esc(person.id)}"><p>${justContacted ? 'Contact recorded for ' : ''}<strong>${esc(person.title)}</strong></p>
    <button type="button" class="button outline" data-action="follow-next-week" data-day="${next}" data-id="${esc(person.id)}">${icon('plan', 15)}${person.cadence && person.cadence !== 7 ? 'In ' + esc(person.cadence) + ' days' : 'Next week'}</button>
    <label class="form-field">Pick a date<input name="due" type="date" value="${esc(person.due || next)}" required></label><p class="form-error" role="alert"></p>
    <div class="form-actions"><span></span><button type="button" class="button outline" data-action="dismiss">${justContacted ? 'Skip' : 'Cancel'}</button><button class="button primary">Set date</button></div></form>`,
    'plan',
  )
  overlay.querySelector<EditorForm>('#follow-up-form').editState = {
    kind: 'people',
    existing: true,
    base: { ...person },
    restoreId: data.restoreId,
  }
}
function focusPerson(id) {
  const name = [...document.querySelectorAll<HTMLElement>('.contact-profile .card-name')].find(
    (b) => b.dataset.id === id,
  )
  name?.focus({ preventScroll: true })
  name?.closest('article')?.scrollIntoView({ block: 'nearest' })
  return name
}
function setTheme(id) {
  if (!themes.some((t) => t.id === id)) return
  setMatching(false)
  data.theme = id
  commit()
  document.documentElement.dataset.theme = id
}
function showEditIssue(form, issue) {
  let panel = form.querySelector('.edit-issue')
  if (!panel) {
    panel = document.createElement('section')
    panel.className = 'edit-issue'
    form.querySelector('.form-error').before(panel)
  }
  form.editState.issue = issue
  if (issue.conflicts) {
    panel.innerHTML =
      '<h3>Changed in another window</h3><p>Choose which value to save for each field.</p>' +
      issue.conflicts
        .map(({ key, mine, current }, i) => {
          const control = form.elements[key],
            label = control.labels[0]?.textContent || key
          const valueText = (v) =>
            esc(
              control.options
                ? ([...control.options].find((o) => o.value === String(v))?.textContent ?? v)
                : v,
            ) || '(empty)'
          return `<fieldset class="field-conflict"><legend>${esc(label)}</legend>${[
            ['mine', 'Your edit', mine],
            ['current', 'Latest saved', current],
          ]
            .map(
              ([use, caption, value]) =>
                `<label><input type="radio" required name="resolve-${i}" data-resolution="${i}" value="${use}"><span><small>${caption}</small>${valueText(value)}</span></label>`,
            )
            .join('')}</fieldset>`
        })
        .join('')
    panel.querySelector('input').focus()
  } else {
    const s = issue.slot
    panel.innerHTML =
      '<h3>Time already booked</h3>' +
      issue.collisions
        .map(
          (c) =>
            `<p>${esc(c.title)} · ${esc(c.start)}–${esc(c.end)} · ${c.minutes} min overlap</p>`,
        )
        .join('') +
      `<p>Next free time · ${s.due === form.elements.due.value ? '' : esc(s.due) + ' '}${esc(s.start)}–${esc(s.end)}</p><div class="issue-actions"><button type="button" class="button primary" data-action="move-block">Move to next free time</button><button type="button" class="button outline" data-action="keep-block">Keep both</button></div>`
    panel.querySelector('button').focus()
  }
}
async function submitItem(e) {
  e.preventDefault()
  const elem = e.target as EditorForm,
    edit = elem.editState,
    kind = edit.kind
  if (elem.dataset.saving) return
  const followUpOnly = elem.id === 'follow-up-form'
  const fields: Record<string, FieldValue> = followUpOnly
    ? { due: elem.querySelector<HTMLInputElement>('[name=due]').value }
    : {}
  for (const control of elem.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('.form-grid [name]'))
    fields[control.name] = control.value.trim()
  const error = elem.querySelector('.form-error')
  if (!followUpOnly && !fields.title) {
    error.textContent = 'Enter a title.'
    elem.querySelector<HTMLInputElement>('[name=title]').focus()
    return
  }
  if (kind === 'day-plan' && (fields.start || fields.end) && (!fields.start || fields.end <= fields.start)) {
    error.textContent = 'Enter both times, with the end after the start, or leave both empty.'
    return
  }
  if (kind === 'goals') {
    fields.current = Number(fields.current)
    fields.target = Number(fields.target)
  }
  if ('cadence' in fields) fields.cadence = Number(fields.cadence)
  const resolutions = edit.resolutions || {}
  for (const choice of elem.querySelectorAll<HTMLInputElement>('[data-resolution]:checked')) {
    const conflict = edit.issue.conflicts[Number(choice.dataset.resolution)]
    resolutions[conflict.key] = { ...conflict, use: choice.value }
  }
  edit.resolutions = resolutions
  elem.dataset.saving = 'true'
  error.textContent = ''
  try {
    const result = await updateWorkspace(edit.restoreId, (workspace) =>
      elem.isConnected ? saveEditedRecord(workspace, { ...edit, fields }) : { cancelled: true },
    )
    data = result.workspace
    if (!elem.isConnected) return
    if (result.issue) {
      showEditIssue(elem, result.issue)
      return
    }
    if (edit.terminalLine) {
      const block = data['day-plan'].find((b) => b.id === edit.base.id)
      edit.terminalLine.text = `Added block “${block.title}” · ${block.due} ${block.start}–${block.end}.`
      delete edit.terminalLine
      rememberTerminal()
    }
    if (kind === 'notes') state.noteId = edit.base.id
    if (kind === 'day-plan' && route === 'day-plan')
      state.date = data[kind].find((block) => block.id === edit.base.id).due
    dismiss()
    render()
    if (followUpOnly) {
      focusPerson(edit.base.id)
      notify('Follow-up scheduled.')
    } else notify((edit.existing ? 'Updated ' : 'Created ') + appById(kind).singular + '.')
  } catch (err) {
    error.textContent = err.message
  } finally {
    delete elem.dataset.saving
  }
}
let terminalBusy = false
function chooseTerminalRecord(command, matches) {
  openDialog(
    'Choose a record',
    `<div class="terminal-choices"><p>Matches for “${esc(matches.query)}”</p>${matches.records
      .map((r) => {
        const details = [
          r.due ? 'Due ' + r.due : '',
          r.start && r.end ? r.start + '–' + r.end : '',
          r.priority,
          r.done === undefined ? '' : r.done ? 'Complete' : 'Open',
          r.status,
          r.tag,
          r.target ? `${r.current}/${r.target} ${r.unit || ''}` : '',
          r.updated ? 'Edited ' + r.updated : '',
          r.id,
        ]
          .filter(Boolean)
          .join(' · ')
        return `<button type="button" data-pick="${esc(r.id)}"><strong>${esc(r.title)}</strong><small>${esc(details)}</small></button>`
      })
      .join('')}</div>`,
    'terminal',
  )
  const panel = overlay.querySelector<HTMLElement>('.terminal-choices'),
    buttons = [...panel.querySelectorAll('button')]
  buttons[0].focus()
  panel.addEventListener('click', (e) => {
    const pick = (e.target as Element).closest<HTMLElement>('[data-pick]')
    if (!pick) return
    dismiss(false)
    terminalRun(command, pick.dataset.pick)
  })
  panel.addEventListener('keydown', (e) => {
    const i = buttons.findIndex((button) => button === e.target)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      buttons[(i + buttons.length + (e.key === 'ArrowDown' ? 1 : -1)) % buttons.length].focus()
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      buttons[i]?.click()
    }
  })
}
async function terminalRun(command: string, selectedId?: string) {
  if (!command.trim() || terminalBusy) return
  let result,
    error = false,
    blockForm
  try {
    result = terminal.execute(command, {
      data,
      route,
      navigate,
      setTheme,
      commit,
      history: session.lines,
      selectedId,
      prepareBlock: true,
      lock: () =>
        parent.postMessage({ type: 'koritsu-workspace-action', action: 'lock' }, location.origin),
    })
    if (result?.setting) {
      terminalBusy = true
      const { key, value } = result.setting,
        generation = data.restoreId
      if (await confirmSetting(key, value)) {
        await applySetting(key, value, generation)
        data = load()
        result = 'Updated ' + key + ' to ' + value + '.'
      } else result = 'Setting change cancelled.'
    }
    if (result?.block) {
      terminalBusy = true
      const block = result.block
      const saved = await updateWorkspace(data.restoreId, (w) =>
        saveEditedRecord(w, { kind: 'day-plan', base: block, fields: block }),
      )
      data = saved.workspace
      if (saved.issue) {
        openItem('day-plan', null, null, block)
        blockForm = overlay.querySelector<EditorForm>('#item-form')
        showEditIssue(blockForm, saved.issue)
        result = 'Time overlap. Choose a new time or keep both blocks.'
      } else result = 'Added block “' + block.title + '”.'
    }
  } catch (e) {
    if (e instanceof terminal.RecordMatches) {
      chooseTerminalRecord(command, e)
      return
    }
    result = e.message
    error = true
  } finally {
    terminalBusy = false
  }
  if (result?.clear) session.hiddenLines = session.lines.length
  else {
    const line = { command, text: String(result), error }
    session.lines.push(line)
    if (blockForm) blockForm.editState.terminalLine = line
    if (session.lines.length > 80) {
      session.lines.shift()
      session.hiddenLines = Math.max(0, session.hiddenLines - 1)
    }
  }
  session.input = ''
  historyIndex = -1
  draft = ''
  rememberTerminal()
  render()
  if (!overlay.firstChild)
    document.querySelector<HTMLInputElement>('#term-input')?.focus({ preventScroll: true })
  if (!persisted) report('')
}
function shiftDate(n) {
  if (route === 'review') state.week = shift(state.week, n * 7)
  else state.date = shift(state.date, n)
  render()
}
function planningDialog(title, fields, saveLabel, edit) {
  openDialog(
    title,
    `<form id="daily-editor" class="planning-form">${fields}<p class="form-error" role="alert"></p><div class="form-actions"><button type="button" class="button outline" data-action="dismiss">Cancel</button><button class="button primary" type="submit">${saveLabel}</button></div></form>`,
    'plan',
  )
  const f = overlay.querySelector<PlanForm>('#daily-editor')
  f.savePlan = edit
  f.generation = data.restoreId
  f.querySelector<HTMLElement>('input,select,textarea')?.focus()
}
async function planChange(edit, element, message) {
  if (element.dataset.writing) return
  element.dataset.writing = 'true'
  const inDialog = element.closest('dialog')
  try {
    const generation = 'generation' in element ? element.generation : data.restoreId
    const { workspace } = await updateWorkspace(generation, (w) => {
      edit(w)
    })
    data = workspace
    if (inDialog && inDialog.isConnected) dismiss(false)
    render()
    notify(typeof message === 'function' ? message() : message)
  } catch (err) {
    const error = inDialog?.querySelector('.form-error')
    if (error) error.textContent = err.message
    else notify(err.message)
  } finally {
    delete element.dataset.writing
  }
}
function actions(action, el) {
  const id = el.dataset.id
  const day =
    el.closest('[data-plan-day]')?.dataset.planDay || (route === 'day-plan' ? state.date : today())
  switch (action) {
    case 'rock-edit': {
      const rock = dayPlan(data, day).rocks.find((r) => r.id === id)
      if (id && !rock) break
      planningDialog(
        rock ? 'Edit Big Rock' : 'Add Big Rock',
        `<label class="form-field">Outcome<input name="title" required maxlength="220" value="${esc(rock?.title)}"></label>${rock ? '<button type="button" class="delete-button" data-action="rock-delete" data-id="' + esc(id) + '" data-day="' + esc(day) + '">Remove outcome</button>' : ''}`,
        'Save outcome',
        (w, v) => saveRock(w, day, id, v.title, rock?.title),
      )
      break
    }
    case 'rock-delete':
    case 'rock-check': {
      const date = el.dataset.day || day
      if (el.form) el.generation = el.form.generation
      planChange(
        (w) => {
          const rocks = dayPlan(w, date).rocks,
            i = rocks.findIndex((r) => r.id === id)
          if (i < 0) throw Error('This outcome was removed.')
          if (action === 'rock-delete') rocks.splice(i, 1)
          else rocks[i].done = el.getAttribute('aria-checked') !== 'true'
        },
        el,
        action === 'rock-delete' ? 'Outcome removed.' : 'Outcome updated.',
      )
      break
    }
    case 'rock-carry': {
      let result
      planChange(
        (w) => {
          result = carryRocks(w, day)
        },
        el,
        () =>
          `Carried over ${result.added} outcome${result.added === 1 ? '' : 's'}.${result.remaining ? ' ' + result.remaining + ' left on the previous day.' : ''}`,
      )
      break
    }
    case 'day-context': {
      const base = dayPlan(data, day)
      planningDialog(
        'Day details · ' + day,
        `<label class="form-field">Energy<select name="energy"><option value="">Unset</option>${energyLevels.map((v) => `<option ${v === base.energy ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="form-field">Day notes<textarea name="notes" rows="4" maxlength="2000" placeholder="Sleep, commitments, or anything shaping this day">${esc(base.notes)}</textarea></label>`,
        'Save day details',
        (w, v) => saveDayContext(w, day, base, { energy: v.energy, notes: v.notes.trim() }),
      )
      break
    }
    case 'rock-task':
    case 'note-task': {
      const rock = action === 'rock-task'
      const source = rock
        ? dayPlan(data, day).rocks.find((r) => r.id === id)
        : data.notes.find((n) => n.id === id)
      if (source)
        openItem('tasks', null, null, {
          title: source.title,
          details: 'details' in source ? source.details || '' : '',
          tag: 'tag' in source ? source.tag || 'Personal' : 'Personal',
          due: day,
          priority: rock ? 'High' : 'Medium',
          [rock ? 'sourceRock' : 'sourceNote']: id,
        })
      break
    }
    case 'settings-section':
      state.settings = el.dataset.section
      render()
      document
        .querySelector<HTMLElement>('.settings-nav [aria-pressed="true"]')
        .focus({ preventScroll: true })
      break
    case 'workspace-control':
      parent.postMessage(
        { type: 'koritsu-workspace-action', action: el.dataset.control },
        location.origin,
      )
      break
    case 'open-terminal':
      navigate('terminal')
      break
    case 'dismiss':
      dismiss()
      break
    case 'add-task':
      openItem('tasks')
      break
    case 'schedule-task': {
      const t = data.tasks.find((t) => t.id === id)
      const block = t?.personId && data['day-plan'].find((b) => b.taskId === id)
      if (block) openItem('day-plan', block.id)
      else if (t) openItem('day-plan', null, null, scheduleTask(t, data['day-plan']))
      break
    }
    case 'capture-client':
      parent.postMessage({ type: 'koritsu-client-capture', personId: id }, location.origin)
      break
    case 'promise-send':
    case 'promise-reply':
    case 'promise-reopen': {
      const next =
        action === 'promise-send' ? 'send' : action === 'promise-reply' ? 'reply' : 'reopen'
      planChange(
        (w) => changeFollowUp(w, id, next),
        el,
        next === 'send'
          ? 'Marked sent. Waiting for a reply.'
          : next === 'reply'
            ? 'Reply recorded. Follow-up closed.'
            : 'Follow-up reopened.',
      )
      break
    }
    case 'promise-snooze': {
      const task = data.tasks.find((t) => t.id === id)
      if (task && !task.done)
        planningDialog(
          'Snooze follow-up',
          `<p>${esc(task.title)}</p><label class="form-field">Next follow-up date<input type="date" required name="due" value="${shift(task.due > today() ? task.due : today(), 1)}"></label>`,
          'Save date',
          (w, v) => snoozeFollowUp(w, id, task, v.due),
        )
      break
    }
    case 'linked-task':
    case 'linked-person':
      parent.postMessage(
        { type: 'koritsu-open-record', app: action === 'linked-person' ? 'people' : 'tasks', id },
        location.origin,
      )
      break
    case 'move-block':
    case 'keep-block': {
      const form = el.form,
        edit = form.editState
      if (action === 'move-block')
        for (const [key, value] of Object.entries(edit.issue.slot)) form.elements[key].value = value
      edit.keepOverlap = action === 'keep-block' ? edit.issue.signature : ''
      form.requestSubmit()
      break
    }
    case 'add':
      openItem(route, null, el.dataset.status)
      break
    case 'edit':
      openItem(el.dataset.kind, id)
      break
    case 'review-task': {
      const next = document.querySelector<HTMLTextAreaElement>('#review-form [name=next]')
      const text =
        next.value.slice(next.selectionStart, next.selectionEnd).trim() || next.value.trim()
      const firstLine = text.split(/\r?\n/)[0].trim()
      if (text)
        openItem('tasks', null, null, {
          title: firstLine.slice(0, 220),
          details: text !== firstLine || text.length > 220 ? text : '',
          due: '',
        })
      break
    }
    case 'follow-up': {
      const p = data.people.find((p) => p.id === id)
      if (p) followUp(p)
      break
    }
    case 'follow-next-week':
      el.form.elements.due.value = el.dataset.day
      el.form.requestSubmit()
      break
    case 'task-check': {
      const t = data.tasks.find((x) => x.id === id)
      if (!t) break
      t.done = !t.done
      t.completed = t.done ? today() : ''
      commit()
      render()
      report(t.done ? 'Task completed.' : 'Task reopened.')
      break
    }
    case 'habit-day': {
      const h = data.habits.find((x) => x.id === id)
      if (!h) break
      const date = el.dataset.day,
        level = habitLevel(h, date),
        generation = data.restoreId
      openDialog(
        h.title,
        `<div class="planning-form habit-check-picker"><p>${esc(date)}${h.anchor ? ' · Anchor: ' + esc(h.anchor) : ''}</p>${['Full', 'Min'].map((l) => `<button type="button" class="button outline" data-level="${l}" aria-pressed="${l === level}"><strong>${l}</strong><span>${esc(l === 'Full' ? h.full || 'Standard version' : h.min || 'Smallest version')}</span></button>`).join('')}${level ? '<button class="button outline" data-level="">Clear check-in</button>' : ''}<p class="form-error" role="alert"></p></div>`,
        'repeat',
      )
      const panel = overlay.querySelector<HTMLElement>('.habit-check-picker')
      panel.querySelector('button').focus()
      panel.onclick = (e) => {
        const b = (e.target as Element).closest<HTMLElement & { generation?: string }>(
          '[data-level]',
        )
        if (!b) return
        b.generation = generation
        planChange(
          (w) => {
            const latest = w.habits.find((r) => r.id === id)
            if (!latest) throw Error('This habit was removed.')
            setHabitLevel(latest, date, b.dataset.level)
          },
          b,
          b.dataset.level ? b.dataset.level + ' check-in saved.' : 'Check-in cleared.',
        )
      }
      break
    }
    case 'goal-plus': {
      const g = data.goals.find((x) => x.id === id)
      if (!g) break
      g.current = Math.min(g.target, g.current + 1)
      commit()
      render()
      report('Goal progress saved.')
      break
    }
    case 'contacted': {
      const p = data.people.find((x) => x.id === id)
      if (!p) break
      recordContact(p)
      commit()
      render()
      focusPerson(id)
      followUp(p, true)
      break
    }
    case 'reset-search':
      state.query = ''
      render()
      document.querySelector<HTMLInputElement>('#search')?.focus()
      break
    case 'read-note':
      state.noteId = id
      renderCollection()
      document
        .querySelector<HTMLElement>('.note-index [aria-pressed="true"]')
        ?.focus({ preventScroll: true })
      break
    case 'pick-day':
      state.date = el.dataset.day
      render()
      document
        .querySelector<HTMLElement>('.plan-week [aria-pressed="true"]')
        ?.focus({ preventScroll: true })
      break
    case 'filter':
      state.filter = el.dataset.filter
      render()
      document.querySelector<HTMLElement>('.tabs .selected')?.focus()
      break
    case 'prev-date':
      shiftDate(-1)
      break
    case 'next-date':
      shiftDate(1)
      break
    case 'terminal-help':
      terminalRun('help')
      break
    case 'request-delete': {
      const k = el.dataset.kind,
        r = data[k]?.find((x) => x.id === id)
      if (!r) break
      openDialog(
        'Delete ' + appById(k).singular,
        `<div class="delete-content"><p>Delete “${esc(r.title)}” from your workspace?${k === 'people' && data.tasks.some((t) => t.personId === id) ? ' Linked follow-ups will become ordinary tasks.' : ''}</p><div class="form-actions"><span></span><button class="button outline" data-action="edit" data-kind="${k}" data-id="${esc(id)}">Cancel</button><button class="button danger" data-action="delete" data-kind="${k}" data-id="${esc(id)}">Delete</button></div></div>`,
        'trash',
      )
      break
    }
    case 'delete': {
      const k = el.dataset.kind
      planChange(
        (w) => {
          w[k] = w[k].filter((x) => x.id !== id)
          if (k === 'people')
            for (const t of w.tasks) {
              if (t.personId === id) {
                delete t.personId
                delete t.sentOn
              }
            }
          if (k === 'tasks')
            for (const b of w['day-plan']) {
              if (b.taskId === id) delete b.taskId
            }
        },
        el,
        'Item deleted.',
      )
      break
    }
  }
}
document.addEventListener('click', (e) => {
  if (
    route === 'terminal' &&
    (e.target as Element).closest('.terminal-scroll') &&
    !(e.target as Element).closest('input,a,button') &&
    !window.getSelection()?.toString()
  ) {
    document.querySelector<HTMLInputElement>('#term-input')?.focus({ preventScroll: true })
  }
  const el = (e.target as Element).closest<HTMLElement>('[data-action],a[href]')
  if (!el || e.defaultPrevented) return
  if (el instanceof HTMLAnchorElement) {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      el.target === '_blank'
    )
      return
    const dest = new URL(el.href)
    if (dest.origin !== location.origin) return
    const id = dest.pathname.split('/').filter(Boolean)[0]
    if (appById(id)) {
      e.preventDefault()
      navigate(id)
    }
  } else actions(el.dataset.action, el)
})
document.addEventListener('input', (e) => {
  if (
    !(
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    )
  )
    return
  const form = e.target.form as EditorForm | null
  if (
    form?.editState?.issue &&
    ((e.target as Element).closest('.form-grid') ||
      (form.id === 'follow-up-form' && e.target.name === 'due'))
  ) {
    form.querySelector('.edit-issue')?.remove()
    form.editState.issue = null
    form.editState.keepOverlap = ''
  }
  if (e.target.id === 'command-search') {
    state.commandQuery = e.target.value
    document.querySelector('#command-reference').innerHTML = settings.commandReference(
      state.commandQuery,
    )
  }
  if (e.target.form?.id === 'review-form' && reviewFields.includes(e.target.name)) {
    const form = e.target.form
    writeDraft(form.dataset.week, e.target.name, e.target.value)
    form.querySelector('#draft-status').textContent = draftStatus(form.dataset.week)
    form.querySelector<HTMLButtonElement>('[data-action="review-task"]').disabled = !form
      .querySelector<HTMLTextAreaElement>('[name=next]')
      .value.trim()
  }
  if (e.target.id === 'search') {
    state.query = e.target.value
    renderCollection()
  }
  if (e.target.id === 'term-input') {
    session.input = e.target.value
    e.target.classList.toggle('filled', !!e.target.value)
    rememberTerminal()
  }
})
document.addEventListener('change', (e) => {
  if (!(e.target instanceof HTMLInputElement)) return
  if (e.target.id === 'selected-date' && e.target.value) {
    if (route === 'review') state.week = weekStart(e.target.value)
    else state.date = e.target.value
    render()
  }
})
document.addEventListener('submit', async (e) => {
  if (!(e.target instanceof HTMLFormElement)) return
  const f = e.target
  if (f.id === 'daily-editor') {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(f))
    await planChange((w) => (f as PlanForm).savePlan(w, values), f, 'Saved.')
    return
  }
  if (f.id === 'profile-settings') {
    e.preventDefault()
    const feedback = f.querySelector('.profile-feedback'),
      name = f.querySelector<HTMLInputElement>('[name=displayName]'),
      style = f.querySelector<HTMLInputElement>('[name=loginStyle]:checked').value
    try {
      validateSetting('name', name.value)
      validateSetting('login', style)
      const changeName = name.value.trim() !== name.defaultValue,
        changeStyle = !f.querySelector<HTMLInputElement>('[name=loginStyle]:checked').defaultChecked
      const displayName = name.value.trim()
      const result = await updateWorkspace(data.restoreId, (w) => {
        w.profile ??= {}
        if (changeName) w.profile.displayName = displayName
        if (changeStyle) w.profile.loginStyle = style
      })
      data = result.workspace
      render()
      document.querySelector('.profile-feedback').textContent = 'Profile saved.'
    } catch (err) {
      feedback.textContent = err.message
    }
    return
  }
  if (f.id === 'item-form' || f.id === 'follow-up-form') submitItem(e)
  if (f.classList.contains('terminal-form')) {
    e.preventDefault()
    terminalRun(document.querySelector<HTMLInputElement>('#term-input').value)
  }
  if (f.id === 'review-form') {
    e.preventDefault()
    const week = f.dataset.week,
      values = Object.fromEntries(new FormData(f))
    data.review[week] = Object.fromEntries(
      Object.entries(values).map(([field, value]) => [field, String(value)]),
    )
    if (await commit()) {
      clearSavedDraft(week, values)
      if (state.week === week) render()
      report('Weekly review saved.')
    }
  }
})
function workspaceContext(x, y) {
  parent.postMessage({ type: 'koritsu-context', x, y }, location.origin)
}
document.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  workspaceContext(e.clientX, e.clientY)
})
document.addEventListener('keydown', (e) => {
  const shortcut = matchShortcut(e)
  if (shortcut) {
    e.preventDefault()
    if (e.repeat) return
    if (shortcut === 'workspace-menu') {
      const box = (e.target as Element).getBoundingClientRect()
      workspaceContext(box.left + 12, box.top + 12)
    } else if (overlay.firstChild && shortcut !== 'lock') {
      if (shortcut === 'launcher') dismiss()
    } else
      parent.postMessage({ type: 'koritsu-workspace-action', action: shortcut }, location.origin)
    return
  }
  if (e.key === 'Escape' && !document.querySelector('dialog[open]'))
    parent.postMessage({ type: 'koritsu-return-desktop' }, location.origin)
  if (e.target instanceof HTMLInputElement && e.target.id === 'term-input' && !e.isComposing) {
    if (e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'l') {
      e.preventDefault()
      session.hiddenLines = session.lines.length
      rememberTerminal()
      render()
      return
    }
  }
  if (
    e.target instanceof HTMLInputElement &&
    e.target.id === 'term-input' &&
    ['ArrowUp', 'ArrowDown'].includes(e.key) &&
    session.lines.length
  ) {
    e.preventDefault()
    if (historyIndex === -1) draft = e.target.value
    if (e.key === 'ArrowUp') historyIndex = Math.min(historyIndex + 1, session.lines.length - 1)
    else historyIndex = Math.max(-1, historyIndex - 1)
    e.target.value =
      historyIndex === -1 ? draft : session.lines[session.lines.length - 1 - historyIndex].command
    e.target.dispatchEvent(new Event('input', { bubbles: true }))
  }
})
function updateAppearance() {
  data.theme = load().theme
  document.documentElement.dataset.theme = effectiveTheme(data.theme)
}
window.addEventListener('storage', (e) => {
  if (route === 'review' && e.key?.startsWith(draftPrefix + state.week + '.')) render()
  if (e.key === DB_KEY && !pendingWrites) {
    const fresh = load()
    const sameContent = JSON.stringify({ ...fresh, theme: data.theme }) === JSON.stringify(data)
    data = fresh
    const form = document.querySelector<HTMLFormElement>('#profile-settings')
    if (form) {
      const p = profile(data),
        name = form.querySelector<HTMLInputElement>('[name=displayName]')
      if (name.value === name.defaultValue) name.value = p.name
      name.defaultValue = p.name
      const radios = [...form.querySelectorAll<HTMLInputElement>('[name=loginStyle]')],
        dirty = radios.some((r) => r.checked !== r.defaultChecked)
      const selected = dirty
        ? form.querySelector<HTMLInputElement>('[name=loginStyle]:checked').value
        : p.style
      for (const r of radios) {
        r.defaultChecked = r.value === p.style
        r.checked = r.value === selected
      }
    }
    if (sameContent || route === 'settings') updateAppearance()
    else render()
  }
  if (e.key === wallpaperKey || e.key === matchKey) updateAppearance()
})
const backBar = document.createElement('nav')
backBar.className = 'page-navigation'
backBar.setAttribute('aria-label', 'Desktop navigation')
backBar.innerHTML = `<a href="/${route}">${icon('left', 15)} Restore window</a>`
if (route !== 'terminal') document.body.prepend(backBar)
backBar.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('a') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
    return
  e.preventDefault()
  e.stopPropagation()
  parent.postMessage({ type: 'koritsu-return-desktop' }, location.origin)
})
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== parent) return
  if (e.data?.type === 'koritsu-clear-terminal' && route === 'terminal') terminalRun('clear')
  if (e.data?.type === 'koritsu-appearance') updateAppearance()
  if (e.data?.type === 'koritsu-record') {
    const id = e.data.id
    if (route === 'review') {
      if (!Object.hasOwn(data.review, id)) {
        notify('This review is no longer available.')
        return
      }
      state.week = id
      render()
      document.querySelector<HTMLTextAreaElement>('#review-form textarea')?.focus()
      return
    }
    const record = data[route]?.find?.((r) => r.id === id)
    if (!record) {
      notify('This item is no longer available.')
      return
    }
    const currentForm = overlay.querySelector<EditorForm>('#item-form')
    if (
      currentForm?.editState?.kind === route &&
      currentForm.dataset.id === id &&
      currentForm.editState.restoreId === data.restoreId
    ) {
      currentForm.querySelector<HTMLInputElement>('[name=title]').focus()
      return
    }
    dismiss(false)
    state.query = ''
    state.filter = 'All'
    if (route === 'notes') state.noteId = id
    if (route === 'day-plan') state.date = record.due
    render()
    if (route === 'people') focusPerson(id)
    else if (route === 'notes')
      document.querySelector<HTMLElement>('.note-index [aria-pressed="true"]')?.focus()
    else openItem(route, id)
  }
  if (e.data?.type === 'koritsu-page-mode')
    document.body.classList.toggle('page-content', e.data.page === true)
})
parent.postMessage({ type: 'koritsu-app-ready' }, location.origin)
const focusWindow = () => parent.postMessage({ type: 'koritsu-focus' }, location.origin)
let nearDock = false
function reportDockProximity(near) {
  if (near === nearDock) return
  nearDock = near
  parent.postMessage({ type: 'koritsu-dock-proximity', near }, location.origin)
}
document.addEventListener(
  'pointermove',
  (e) => {
    if (!document.body.classList.contains('page-content') || e.pointerType === 'touch') return
    reportDockProximity(e.clientY >= innerHeight - 88)
  },
  { passive: true },
)
document.documentElement.addEventListener('pointerleave', () => reportDockProximity(false))
document.addEventListener('pointerdown', focusWindow, true)
// A restored iframe can receive focus during loading. Only user input raises a window.
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Tab') focusWindow()
  },
  true,
)
if (route === 'today') {
  function refreshDay() {
    const day = today()
    if (day !== currentDay) {
      currentDay = day
      render()
    }
  }
  function scheduleMidnight() {
    const midnight = new Date()
    midnight.setHours(24, 0, 0, 0)
    setTimeout(() => {
      refreshDay()
      scheduleMidnight()
    }, midnight.getTime() - Date.now())
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshDay()
  })
  scheduleMidnight()
}
render()
