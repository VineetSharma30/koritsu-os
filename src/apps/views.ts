import type { Task, Habit, Goal, Project, Person, Note, Block, Workspace } from '../core/types.ts'
import { button } from '../ui/button.ts'
import { followUpCard } from './client-follow-up.ts'
import { today, fmt, shift, weekStart, dueLabel, recentDays } from '../core/dates.ts'
import { appById, followUpCadences } from '../core/catalog.ts'
import { esc } from '../ui/html.ts'
import { streak, habitLevel, habitTotals } from '../core/records.ts'
import { icon } from '../ui/icons.ts'
import {
  taskRow,
  tag,
  personAvatar,
  terminalPanel,
  bigRocks,
  sourceTaskButton,
} from './overview.ts'
import { reviewDraft, draftStatus } from '../features/review/drafts.ts'
import { overlaps, dayPlan } from '../core/planning.ts'

const plurals = {
  'day-plan': 'blocks',
  tasks: 'tasks',
  habits: 'habits',
  goals: 'goals',
  projects: 'projects',
  people: 'people',
  notes: 'notes',
}
const projectStates = ['Planning', 'In progress', 'Complete']
const filters = ['All', 'Open', 'Due today', 'Overdue', 'Complete']
const weekDays = (start) => Array.from({ length: 7 }, (_, i) => shift(start, i))
const dateLabel = (day) => fmt(day, { month: 'short', day: 'numeric' })
const edit = (kind, item, label = 'Edit') =>
  button(
    'edit',
    label,
    'edit',
    label ? 'button outline tiny' : 'icon-button',
    `data-kind="${kind}" data-id="${esc(item.id)}" aria-label="Edit ${esc(item.title)}"`,
  )
const titleButton = (kind, item) =>
  `<button class="card-name" data-action="edit" data-kind="${kind}" data-id="${esc(item.id)}">${esc(item.title)}</button>`
const search = (route, state) =>
  `<label class="search">${icon('search', 15)}<input id="search" type="search" placeholder="Search ${plurals[route]}" aria-label="Search ${plurals[route]}" value="${esc(state.query)}"></label>`
const dateField = (type, date) =>
  `<div class="date-control"><button data-action="prev-date" aria-label="Previous ${type}" class="icon-button">${icon('left', 16)}</button><input type="date" value="${date}" aria-label="Selected ${type}" id="selected-date" required><button data-action="next-date" aria-label="Next ${type}" class="icon-button">${icon('right', 16)}</button></div>`
function blank(route, message, action = 'add', label = 'New ' + appById(route).singular) {
  return `<div class="blank-state">${icon(appById(route).icon, 26)}<h3>${esc(message)}</h3>${button(action, label, action === 'add' ? 'plus' : null, 'button outline', action === 'filter' ? 'data-filter="All"' : '')}</div>`
}
function taskGroup(t: Task) {
  if (t.done) return 'Completed'
  if (t.personId && t.sentOn) return 'Waiting for reply'
  if (!t.due) return 'Unscheduled'
  if (t.due < today()) return 'Overdue'
  return t.due === today() ? 'Due today' : 'Upcoming'
}
function taskView(items: Task[], data: Workspace) {
  const people = new Map(data.people.map((p) => [p.id, p]))
  const groups = new Map(
    ['Overdue', 'Due today', 'Upcoming', 'Waiting for reply', 'Unscheduled', 'Completed'].map(
      (name) => [name, []],
    ),
  )
  for (const item of items) groups.get(taskGroup(item)).push(item)
  return `<div class="all-tasks">${[...groups]
    .filter(([, list]) => list.length)
    .map(
      ([name, list]) =>
        `<section class="task-group"><h2>${name}<small>${list.length}</small></h2>${list
          .sort((a, b) => (a.due || '').localeCompare(b.due || ''))
          .map((t) =>
            people.has(t.personId) ? followUpCard(t, people.get(t.personId)) : taskRow(t, true),
          )
          .join('')}</section>`,
    )
    .join('')}</div>`
}
function habitView(items: Habit[]) {
  const days = recentDays(),
    now = today()
  return `<section class="habit-log"><div class="habit-columns habit-dates"><span>Habit</span><div class="week-cells">${days.map((d) => `<time datetime="${d}" class="${d === now ? 'is-today' : ''}"><small>${fmt(d, { weekday: 'short' }).slice(0, 2)}</small>${Number(d.slice(-2))}</time>`).join('')}</div></div>
    ${items
      .map(
        (
          h,
        ) => `<article class="habit-columns habit-entry"><div class="habit-identity"><span class="app-symbol">${icon(h.icon || 'leaf', 19)}</span><div>${titleButton('habits', h)}<small>${esc(h.tag)}${h.tag ? ' · ' : ''}${streak(h)} day streak</small></div></div>
      <div class="week-cells">${days
        .map((d) => {
          const level = habitLevel(h, d)
          return `<button class="habit-cell ${d === now ? 'is-today' : ''}" aria-label="${esc(h.title)} ${d} · ${level || 'No check-in'}" title="${level || 'Check in'}" aria-pressed="${!!level}" data-action="habit-day" data-id="${esc(h.id)}" data-day="${d}">${level || '<i></i>'}</button>`
        })
        .join('')}</div>
      ${
        h.anchor || h.full || h.min
          ? `<dl class="habit-versions">${[
              ['Anchor', h.anchor],
              ['Full', h.full],
              ['Min', h.min],
            ]
              .filter(([, v]) => v)
              .map(([label, v]) => `<div><dt>${label}</dt><dd>${esc(v)}</dd></div>`)
              .join('')}</dl>`
          : ''
      }</article>`,
      )
      .join('')}</section>`
}
function goalView(items: Goal[]) {
  return `<div class="goal-list">${items
    .map((g) => {
      const achieved = g.current >= g.target
      const percent =
        g.target > 0
          ? Math.min(achieved ? 100 : 99, Math.max(0, Math.round((g.current / g.target) * 100)))
          : 0
      return `<article class="goal-entry"><div class="goal-ring" style="--progress:${percent}%" aria-label="${percent} percent complete"><strong>${percent}<small>%</small></strong></div>
      <div class="goal-copy">${titleButton('goals', g)}${g.details ? `<p>${esc(g.details)}</p>` : ''}<div class="goal-measure"><b>${esc(g.current)} / ${esc(g.target)}</b> ${esc(g.unit)}${g.due ? ' · Due ' + dueLabel(g.due) : ''}</div></div>
      <div class="goal-actions">${button('goal-plus', achieved ? 'Achieved' : 'Add 1 ' + esc(g.unit || 'step'), achieved ? 'check' : 'plus', 'button outline tiny', `data-id="${esc(g.id)}" ${achieved ? 'disabled' : ''}`)}${edit('goals', g, '')}</div></article>`
    })
    .join('')}</div>`
}
function projectView(items: Project[]) {
  return `<div class="project-board">${projectStates
    .map((status, i) => {
      const list = items.filter((p) => p.status === status)
      return `<section class="project-lane lane-${i}"><header><i></i><h2>${status}</h2><small>${list.length}</small></header>
      ${list.map((p) => `<article class="project-slip">${titleButton('projects', p)}${p.nextStep ? `<p class="project-next"><strong>Next step</strong> ${esc(p.nextStep)}</p>` : ''}${p.details ? `<p>${esc(p.details)}</p>` : ''}<footer><small>${icon('plan', 13)} ${p.due ? dueLabel(p.due) : 'No due date'}</small>${edit('projects', p, '')}</footer></article>`).join('')}
      ${button('add', 'Add project', 'plus', 'board-add', `data-status="${status}"`)}</section>`
    })
    .join('')}</div>`
}
function peopleView(items: Person[], data: Workspace) {
  const promises = new Map<string, Task[]>()
  for (const t of data.tasks) {
    if (!t.personId) continue
    if (!promises.has(t.personId)) promises.set(t.personId, [])
    promises.get(t.personId).push(t)
  }
  const byFollowUp = [...items].sort(
    (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.title.localeCompare(b.title),
  )
  return `<div class="contact-grid">${byFollowUp
    .map((p, i) => {
      const date = p.due || p.contacted,
        contactedToday = p.contacted === today()
      const linked = (promises.get(p.id) || []).sort((a, b) => a.due.localeCompare(b.due))
      const closed = linked.filter((t) => t.done)
      return `<article class="contact-card" aria-label="${esc(p.title)}">
      <header>${personAvatar(p.title, i)}<div class="contact-profile"><h3>${titleButton('people', p)}</h3>${tag(p.tag)}</div>${edit('people', p, '')}</header>
      ${p.details ? `<p class="contact-details">${esc(p.details)}</p>` : ''}
      ${p.lastConversation ? `<p class="conversation"><b>Last conversation</b> ${esc(p.lastConversation)}</p>` : ''}
      <section class="contact-promises"><div class="promise-heading"><h4>Client follow-ups</h4>${button('capture-client', 'Add follow-up', 'plus', 'button outline tiny', `data-id="${esc(p.id)}"`)}</div>
      ${linked
        .filter((t) => !t.done)
        .map((t) => followUpCard(t, p, false))
        .join('')}
      ${closed.length ? `<details><summary>Closed follow-ups (${closed.length})</summary>${closed.map((t) => followUpCard(t, p, false)).join('')}</details>` : ''}</section>
      <footer><div class="contact-next"><small>${p.due || !p.contacted ? 'Next follow-up' : 'Last contacted'}</small><strong>${date ? dueLabel(date) : 'Unscheduled'}</strong>${p.cadence ? `<small>${esc(followUpCadences.get(p.cadence))}</small>` : ''}</div>
        ${contactedToday ? button('follow-up', p.due ? 'Change date' : 'Set next follow-up', 'plan', 'button outline tiny', `data-id="${esc(p.id)}"`) : button('contacted', 'Mark contacted', 'check', 'button outline tiny', `data-id="${esc(p.id)}"`)}</footer>
    </article>`
    })
    .join('')}</div>`
}
function notesView(items: Note[], selectedId: string, tasks: Task[]) {
  const sorted = [...items].sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))
  const current = sorted.find((n) => n.id === selectedId) || sorted[0]
  return `<div class="notebook"><nav class="note-index" aria-label="Notes">${sorted.map((n) => `<button data-action="read-note" data-id="${esc(n.id)}" aria-pressed="${n === current}"><strong>${esc(n.title)}</strong><small>${n.updated ? dateLabel(n.updated) : ''}${n.tag ? ' · ' + esc(n.tag) : ''}</small></button>`).join('')}</nav>
    <article class="note-sheet"><header>${tag(current.tag)}${sourceTaskButton(tasks, 'sourceNote', current.id)}${edit('notes', current, 'Edit note')}</header><h2>${esc(current.title)}</h2>
    ${current.updated ? `<small>Edited ${dateLabel(current.updated)}</small>` : ''}<div class="note-text">${esc(current.details || 'This note is empty.')}</div></article></div>`
}
function planView(items: Block[], data: Workspace) {
  const minutes = (time) => {
    const [h, m] = time.split(':').map(Number)
    return h * 60 + m
  }
  return `<div class="schedule-list">${[...items]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((p) => {
      const duration = minutes(p.end) - minutes(p.start)
      const task = p.taskId && data.tasks.find((t) => t.id === p.taskId)
      const conflicts = overlaps(p, data['day-plan'])
      return `<article class="schedule-block"><div class="schedule-time"><strong>${esc(p.start || 'Any time')}</strong><small>${esc(p.end)}</small></div><div class="schedule-item"><div>${titleButton('day-plan', p)}<div class="schedule-meta">${tag(p.tag)}<small>${p.start ? duration + ' min' : 'Date only'}</small></div>${task ? button('linked-task', 'Open task', 'tasks', 'button outline tiny', 'data-id="' + esc(task.id) + '"') : ''}${conflicts.map((c) => `<small class="block-overlap">Overlaps ${esc(c.title)} · ${c.minutes} min</small>`).join('')}</div>${edit('day-plan', p, '')}</div></article>`
    })
    .join('')}</div>`
}
export function collectionBody(route, data, state) {
  let items = data[route]
  if (route === 'tasks') {
    if (state.filter === 'Open') items = items.filter((t) => !t.done)
    if (state.filter === 'Complete') items = items.filter((t) => t.done)
    if (state.filter === 'Due today' || state.filter === 'Overdue')
      items = items.filter(
        (t) =>
          !t.done && t.due && (state.filter === 'Due today' ? t.due === today() : t.due < today()),
      )
  }
  if (route === 'day-plan') items = items.filter((p) => p.due === state.date)
  const q = state.query.trim().toLowerCase()
  if (route === 'day-plan') {
    const people = new Map<string, Person>(data.people.map((p) => [p.id, p]))
    const due = data.tasks.filter(
      (t: Task) =>
        t.due === state.date &&
        people.has(t.personId) &&
        [t.title, people.get(t.personId).title, people.get(t.personId).lastConversation].some((v) =>
          v?.toLowerCase().includes(q),
        ),
    )
    if (due.length) {
      const blocks = items.filter((b) =>
        [b.title, b.tag, b.details].some((v) => v?.toLowerCase().includes(q)),
      )
      return (
        `<section class="plan-promises"><h2>Client follow-ups</h2>${due.map((t) => followUpCard(t, people.get(t.personId))).join('')}</section>` +
        (blocks.length ? planView(blocks, data) : '')
      )
    }
  }
  if (q)
    items = items.filter((x) =>
      [x.title, x.tag, x.details].some((v) => v?.toLowerCase().includes(q)),
    )
  if (!items.length && q)
    return blank(route, 'No matching ' + plurals[route], 'reset-search', 'Clear search')
  if (!items.length && route === 'tasks' && state.filter !== 'All')
    return blank(
      route,
      {
        Open: 'No open tasks',
        Overdue: 'No overdue tasks',
        'Due today': 'Nothing due today',
        Complete: 'No completed tasks',
      }[state.filter],
      'filter',
      'Show all tasks',
    )
  if (!items.length && route !== 'projects')
    return blank(
      route,
      route === 'day-plan' ? 'Your day plan is open' : 'No ' + plurals[route] + ' here yet',
    )
  if (route === 'notes') return notesView(items, state.noteId, data.tasks)
  return {
    tasks: taskView,
    habits: habitView,
    goals: goalView,
    projects: projectView,
    people: peopleView,
    'day-plan': planView,
  }[route](items, data)
}
export function collection(route, data, state) {
  const names = {
    habits: 'Last seven days',
    goals: 'Goal progress',
    projects: 'Project board',
    people: 'Contacts',
    notes: 'Notebook',
  }
  const control =
    route === 'tasks'
      ? `<div class="tabs" aria-label="Task filters">${filters.map((f) => `<button class="${state.filter === f ? 'selected' : ''}" data-action="filter" aria-pressed="${state.filter === f}" data-filter="${f}">${f}</button>`).join('')}</div>`
      : route === 'day-plan'
        ? dateField('day', state.date)
        : `<h2>${names[route]}</h2>`
  const week =
    route === 'day-plan'
      ? `<nav class="plan-week" aria-label="Days of the week">${weekDays(weekStart(state.date))
          .map(
            (d) =>
              `<button data-action="pick-day" data-day="${d}" aria-pressed="${state.date === d}" aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}"><small>${fmt(d, { weekday: 'short' })}</small><b>${Number(d.slice(-2))}</b><i class="${data[route].some((b) => b.due === d) || data.tasks.some((t) => t.personId && t.due === d) ? 'has-block' : ''}"></i></button>`,
          )
          .join('')}</nav>`
      : ''
  const day = dayPlan(data, state.date)
  const planning =
    route === 'day-plan'
      ? `<div class="daily-planning">${bigRocks(data, state.date)}<section class="panel day-context"><header><h2>${icon('sun', 18)} Day details</h2>${button('day-context', 'Edit', 'edit', 'button outline tiny')}</header><p><b>Energy</b> · ${esc(day.energy) || 'Unset'}</p>${day.notes ? `<p class="day-notes">${esc(day.notes)}</p>` : '<p>No day notes yet.</p>'}</section></div>`
      : ''
  return `<section class="collection"><div class="collection-toolbar">${control}${search(route, state)}</div>${week}${planning}<div id="collection-body">${collectionBody(route, data, state)}</div></section>`
}
export function reviewView(data: Workspace, week: string) {
  const days = weekDays(week),
    end = days[6],
    within = (d) => d && d >= week && d <= end
  const totals = habitTotals(data.habits, week, end)
  const metrics = [
    ['tasks', 'Tasks completed', data.tasks.filter((t) => t.done && within(t.completed)).length],
    ['repeat', 'Full check-ins', totals.Full],
    ['leaf', 'Min check-ins', totals.Min],
    [
      'people',
      'People contacted',
      data.people.filter((p) => (p.contactDays || [p.contacted]).some(within)).length,
    ],
  ]
  const record = { ...data.review[week], ...reviewDraft(week) }
  return `<section class="review-journal"><div class="collection-toolbar"><h2>${dateLabel(week)} – ${dateLabel(end)}</h2>${dateField('week', week)}</div>
    <div class="review-totals">${metrics.map(([ico, label, n]) => `<div>${icon(ico, 17)}<strong>${n}</strong><span>${label}</span></div>`).join('')}</div>
    <form id="review-form" data-week="${week}"><h2>Weekly reflection</h2><div class="reflection-pages">${[
      ['wins', 'What went well?'],
      ['lessons', 'What did you learn?'],
      ['next', 'What matters next week?'],
    ]
      .map(
        ([k, v]) =>
          `<label><span>${v}</span><textarea name="${k}" rows="2">${esc(record[k] || '')}</textarea></label>`,
      )
      .join('')}
    ${button('review-task', 'Create task', 'plus', 'button outline tiny', record.next?.trim() ? '' : 'disabled')}</div>
    <div class="review-save"><button type="submit" class="button primary">${icon('check', 15)}Save review</button><small role="status" id="draft-status">${draftStatus(week) || (data.review[week] ? 'Review saved' : '')}</small></div></form></section>`
}
export function fullTerminal(data, history) {
  return terminalPanel(data, history, 'terminal')
}
