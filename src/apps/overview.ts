import type { TerminalSession } from '../features/terminal/types.ts'
import type { Workspace, Task } from '../core/types.ts'
import { today, fmt, dueLabel, recentDays } from '../core/dates.ts'
import { appById } from '../core/catalog.ts'
import { esc } from '../ui/html.ts'
import { habitLevel } from '../core/records.ts'
import { upcomingFollowUps } from '../core/follow-ups.ts'
import { icon } from '../ui/icons.ts'
import { summary } from '../features/terminal/summary.ts'
import { username } from '../features/account/session.ts'
import { profile } from '../features/account/profile.ts'
import { dayPlan, availableRocks } from '../core/planning.ts'
export const appLink = (id, label, cls = '', accessibleName = '') =>
  `<a href="/${id}" class="${cls}" ${accessibleName ? 'aria-label="' + esc(accessibleName) + '"' : ''}>${label}</a>`
export const tag = (s, cls = '') => (s ? `<span class="tag ${cls}">${esc(s)}</span>` : '')
import { button } from '../ui/button.ts'
import { followUpCard } from './client-follow-up.ts'
export function sourceTaskButton(tasks: Task[], key: 'sourceRock' | 'sourceNote', id: string) {
  const linked = tasks.find((t) => t[key] === id)
  return linked
    ? button(
        'linked-task',
        'Open task',
        'upRight',
        'button outline tiny',
        `data-id="${esc(linked.id)}"`,
      )
    : button(
        key === 'sourceRock' ? 'rock-task' : 'note-task',
        'Create task',
        'plus',
        'button outline tiny',
        `data-id="${esc(id)}"`,
      )
}
export function bigRocks(data: Workspace, day: string) {
  const rocks = dayPlan(data, day).rocks,
    available = availableRocks(data, day)
  return `<section class="panel rocks-panel" data-plan-day="${esc(day)}"><header><h2>${icon('goals', 18)} Big Rocks</h2><small>${rocks.filter((r) => r.done).length} / ${rocks.length} complete</small></header>
    ${rocks.length ? `<ul>${rocks.map((r) => `<li><button role="checkbox" aria-checked="${r.done}" aria-label="Complete ${esc(r.title)}" class="checkbox" data-action="rock-check" data-id="${esc(r.id)}">${r.done ? icon('check', 12) : ''}</button><button class="rock-title" data-action="rock-edit" data-id="${esc(r.id)}">${esc(r.title)}</button>${sourceTaskButton(data.tasks, 'sourceRock', r.id)}</li>`).join('')}</ul>` : '<p>Choose up to three outcomes for this day.</p>'}
    <footer>${button('rock-edit', 'Add outcome', 'plus', 'button outline tiny', rocks.length >= 3 ? 'disabled' : '')}
    ${available.length ? button('rock-carry', 'Carry over unfinished (' + available.length + ')', 'repeat', 'button outline tiny', rocks.length >= 3 ? 'disabled title="Three outcomes already planned"' : '') : ''}</footer></section>`
}
function appStatus(route: string, data: Workspace, day: string) {
  switch (route) {
    case 'tasks':
      return (
        data.tasks.filter((t) => !t.done).length +
        ' open · ' +
        data.tasks.filter((t) => !t.done && t.due === day).length +
        ' due today'
      )
    case 'habits':
      return (
        data.habits.filter((h) => h.days.includes(day)).length +
        ' of ' +
        data.habits.length +
        ' checked in today'
      )
    case 'goals':
      return (
        data.goals.filter((g) => g.current < g.target).length +
        ' in progress · ' +
        data.goals.filter((g) => g.current >= g.target).length +
        ' achieved'
      )
    case 'projects':
      return (
        data.projects.filter((p) => p.status === 'Planning').length +
        ' planned · ' +
        data.projects.filter((p) => p.status === 'In progress').length +
        ' in progress'
      )
    case 'people':
      return (
        data.people.length +
        ' contacts · ' +
        upcomingFollowUps(data).length +
        ' follow-ups due within a week'
      )
    case 'notes':
      return (
        data.notes.length + (data.notes.length === 1 ? ' note' : ' notes') + ' in your notebook'
      )
    case 'day-plan': {
      const n = data['day-plan'].filter((b) => b.due === day).length
      return (
        n +
        (n === 1 ? ' block' : ' blocks') +
        ' scheduled for ' +
        (day === today() ? 'today' : fmt(day, { month: 'short', day: 'numeric' }))
      )
    }
    default:
      return ''
  }
}
export function pageHead(route: string, data: Workspace, day = today()) {
  const app = appById(route),
    isOverview = route === 'today'
  const action = isOverview
    ? button('add-task', 'New task', 'plus', 'button primary')
    : app.singular
      ? button('add', 'New ' + app.singular, 'plus', 'button primary')
      : ''
  const status = isOverview ? '' : appStatus(route, data, day)
  return `<div class="page-head"><div class="app-heading">${isOverview ? '' : '<span class="app-emblem">' + icon(app.icon, 24) + '</span>'}<div>${isOverview ? '<div class="path"><span>~</span> / workspace / overview</div>' : ''}<h1>${isOverview ? 'Workspace overview' : route === 'review' ? 'Weekly review' : app.label}</h1>${status ? '<p class="app-status">' + esc(status) + '</p>' : ''}</div></div><div class="head-actions">${isOverview ? button('open-terminal', 'Terminal', 'prompt', 'button outline') : appLink('today', icon('left', 14) + 'Overview', 'button outline')}${action}</div></div>`
}
function header(iconName: string, title: string, to: string, count: string | number = '') {
  return `<div class="panel-heading"><div class="panel-title"><span class="panel-icon">${icon(iconName, 18)}</span><h2>${title}</h2>${count !== '' ? `<span class="count">${esc(count)}</span>` : ''}</div>${to ? appLink(to, 'View all ' + icon('upRight', 12), 'view-all') : ''}</div>`
}
export function taskRow(t: Task, full = false) {
  return `<div class="task-row ${t.done ? 'complete' : ''}">
  <button type="button" class="checkbox" role="checkbox" aria-checked="${t.done}" aria-label="${t.done ? 'Reopen' : 'Complete'} ${esc(t.title)}" data-action="task-check" data-id="${esc(t.id)}">${t.done ? icon('check', 12) : ''}</button>
  <button class="row-name" data-action="edit" data-kind="tasks" data-id="${esc(t.id)}">${esc(t.title)}${full && t.nextAction ? `<small class="task-next">Next · ${esc(t.nextAction)}</small>` : ''}</button>
  ${t.tag ? tag(t.tag, 'category') : ''}<span class="priority p-${esc(t.priority.toLowerCase())}"><i></i>${esc(t.priority)}</span>
  ${full ? `<button class="icon-button" data-action="schedule-task" data-id="${esc(t.id)}" aria-label="Schedule ${esc(t.title)}" title="Schedule in Day Plan">${icon('plan', 15)}</button><small class="due ${!t.done && t.due && t.due < today() ? 'overdue' : ''}">${esc(dueLabel(t.due))}</small>` : ''}</div>`
}
export function terminalPanel(data: Workspace, history: TerminalSession, route = 'today') {
  const user = esc(username())
  const compact = route !== 'terminal'
  const base = `<div class="command-line"><span class="user-host">${user}@koritsu</span><span class="location">:~</span><span class="dollar">$</span> desk -summary</div>
  <div class="system-output"><div class="ascii-mark" aria-hidden="true">       /\\
      /  \\
     / /\\ \\
    / /  \\ \\     /\\
   / /____\\ \\   /  \\
  /__________\\ /_/\\_\\</div><div class="system-details">${summary(data)
    .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`)
    .join('')}</div></div>`
  const header = compact
    ? `<div class="terminal-title"><span class="terminal-traffic" aria-hidden="true"><i></i><i></i><i></i></span><h2>${icon('prompt', 14)} Terminal</h2>${appLink('terminal', icon('expand', 14), 'terminal-expand', 'Open full terminal')}</div>`
    : ''
  return `<section class="panel terminal-panel ${compact ? 'mini' : 'full-terminal'}" aria-label="Terminal">${header}
  <div class="terminal-scroll">${base}${history.lines
    .slice(history.hiddenLines || 0)
    .map(
      (l) =>
        `<div class="command-line"><span class="user-host">${user}@koritsu</span><span class="location">:~</span><span class="dollar">$</span> ${esc(l.command)}</div><pre class="term-output ${l.error ? 'error' : ''}">${esc(l.text)}</pre>`,
    )
    .join('')}
  <form class="terminal-form" autocomplete="off"><label for="term-input"><span class="user-host">${user}@koritsu</span><span class="location">:~</span><span class="dollar">$</span></label><div class="term-edit"><input id="term-input" aria-label="Terminal command" aria-autocomplete="inline" aria-description="Press Tab or Right Arrow to accept the inline suggestion." aria-describedby="term-suffix" spellcheck="false" autocapitalize="off"><i class="cursor"></i><span class="term-ghost" aria-hidden="true" hidden><span class="term-prefix"></span><span id="term-suffix"></span></span></div></form></div>
  <div class="term-footer"><span><i class="status-dot"></i> shell ready</span><button data-action="terminal-help">Type <b>help</b> for commands ${icon('right', 11)}</button></div></section>`
}
export function personAvatar(name, i = 0) {
  return `<span class="avatar av-${i % 3}">${esc(
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase(),
  )}</span>`
}
export function empty(text) {
  return `<div class="empty">${esc(text)}</div>`
}
export function dashboard(data: Workspace, history: TerminalSession) {
  const day = today(),
    h = new Date().getHours()
  const greeting =
    h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  const focus = data.tasks
    .filter((t) => t.due && (t.due === day || (!t.done && t.due < day)))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due))
  const done = focus.filter((t) => t.done).length
  const habits = data.habits,
    days = recentDays(),
    followUps = upcomingFollowUps(data)
  const blocks = data['day-plan']
    .filter((b) => b.due === day)
    .sort((a, b) => a.start.localeCompare(b.start))
  return `<section class="hero"><div class="hero-scene" style="background-image:url(/assets/olive-range.webp)"></div><div class="hero-shade"></div><div class="hero-content"><div class="hero-date">${icon('plan', 14)}${fmt(day, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</div><h2>${greeting}, ${esc(profile(data).name)}<span>.</span></h2><p>${focus.length - done === 1 ? '1 task' : focus.length - done + ' tasks'} in focus <i>·</i> ${habits.filter((x) => x.days.includes(day)).length} of ${habits.length} habits complete</p>
  ${appLink('day-plan', 'Open day plan ' + icon('arrow', 15), 'hero-link')}</div><div class="wallpaper-label">${icon('sunrise', 13)} <span>Olive Dusk</span></div></section>
  <div class="overview-planning">${bigRocks(data, day)}</div>
  <div class="desktop-grid"><section class="panel focus-panel">${header('focus', 'Today’s focus', 'tasks', focus.length)}
  <div class="focus-list">${
    focus
      .slice(0, 3)
      .map((t) => {
        const person = t.personId && data.people.find((p) => p.id === t.personId)
        return person ? followUpCard(t, person) : taskRow(t)
      })
      .join('') || empty('Your focus list is clear for today.')
  }</div>
  <div class="focus-footer"><span class="progress-track"><i style="width:${focus.length ? (done / focus.length) * 100 : 0}%"></i></span><span>${done} of ${focus.length} complete</span></div></section>
  <section class="panel agenda-panel">${header('plan', 'Today’s schedule', 'day-plan')}<div class="agenda-list">${
    blocks
      .slice(0, 3)
      .map(
        (b) =>
          `<button data-action="edit" data-kind="day-plan" data-id="${esc(b.id)}"><time>${esc(b.start || 'Any time')}</time><span>${esc(b.title)}</span></button>`,
      )
      .join('') || empty('No time blocks scheduled.')
  }</div></section>
  <section class="panel habits-panel">${header('repeat', 'Habit tracker', 'habits')}<div class="tracker-scroll"><div class="tracker-head"><span>Daily habits</span>${days.map((d, i) => `<small class="${i === 6 ? 'current-day' : ''}">${fmt(d, { weekday: 'short' }).slice(0, 1)}</small>`).join('')}</div>
  ${
    habits
      .slice(0, 3)
      .map(
        (h) =>
          `<div class="tracker-row"><button class="habit-name" data-action="edit" data-kind="habits" data-id="${esc(h.id)}">${icon(h.icon || 'leaf', 15)}${esc(h.title)}</button>${days
            .map((d, i) => {
              const level = habitLevel(h, d)
              return `<button class="day-cell ${level ? 'checked' : ''} ${i === 6 ? 'last' : ''}" data-action="habit-day" data-id="${esc(h.id)}" data-day="${d}" aria-label="${esc(h.title)} ${d} · ${level || 'No check-in'}" title="${level || 'Check in'}" aria-pressed="${!!level}">${level === 'Min' ? 'M' : level ? icon('check', 11) : '<i></i>'}</button>`
            })
            .join('')}</div>`,
      )
      .join('') || empty('Create a daily habit in Habits.')
  }</div></section>
  <section class="panel people-panel">${header('people', 'Upcoming follow-ups', 'people')}<div class="follow-list">${
    followUps
      .slice(0, 2)
      .map(
        (f, i) =>
          `<button class="follow-row" data-action="${f.task ? 'linked-person' : 'edit'}" data-kind="people" data-id="${esc(f.person.id)}">${personAvatar(f.person.title, i)}<span class="follow-name"><strong>${esc(f.title)}</strong><small>${esc(f.detail)}</small></span><span class="follow-date">${dueLabel(f.due)}</span></button>`,
      )
      .join('') || empty('No follow-ups scheduled this week.')
  }</div></section>${terminalPanel(data, history)}</div>`
}
