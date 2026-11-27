import { dueLabel, today } from '../../core/dates.ts'
import { esc } from '../../ui/html.ts'
import { activeTasks, duePeople, habitLevel } from '../../core/records.ts'
import { icon } from '../../ui/icons.ts'

export const widgetsKey = 'koritsu.desktop-widgets.v1'
const options = [
  { id: 'tasks', name: 'Focus tasks', icon: 'focus' },
  { id: 'day-plan', name: 'Day plan', icon: 'plan' },
  { id: 'habits', name: 'Daily habits', icon: 'repeat' },
  { id: 'people', name: 'Follow-ups', icon: 'people' },
]
export function selectedWidgets() {
  try {
    const saved = JSON.parse(localStorage.getItem(widgetsKey))
    if (Array.isArray(saved)) return options.filter((o) => saved.includes(o.id)).map((o) => o.id)
  } catch {}
  return ['tasks', 'day-plan']
}
export function widgetSettings() {
  const ids = selectedWidgets()
  return (
    '<fieldset class="widget-options"><legend>Show on desktop</legend>' +
    options
      .map(
        (o) =>
          `<label>${icon(o.icon, 18)} <span>${o.name}</span><input type="checkbox" data-widget-option="${o.id}" ${ids.includes(o.id) ? 'checked' : ''}></label>`,
      )
      .join('') +
    '</fieldset><div class="launch-actions"><button class="button primary" data-action="arrange-widgets">Move &amp; resize widgets</button></div>'
  )
}
function widgetRows(id, data) {
  const day = today()
  if (id === 'tasks') {
    const tasks = activeTasks(data).sort((a, b) => a.due.localeCompare(b.due))
    return {
      count: tasks.length,
      empty: 'Nothing due today.',
      rows: tasks.map(
        (t) =>
          `<div class="widget-row focus-task"><button class="task-hit" data-widget-check="tasks" data-id="${esc(t.id)}" aria-label="Complete ${esc(t.title)}"><i class="widget-check"></i></button><button class="task-link" data-open-task="${esc(t.id)}" title="Open task">${esc(t.title)}</button><small>${t.due < day ? 'Overdue' : esc(t.priority)}</small></div>`,
      ),
    }
  }
  if (id === 'habits') {
    const done = data.habits.filter((h) => h.days.includes(day)).length
    return {
      count: done + '/' + data.habits.length,
      empty: 'No habits to track yet.',
      rows: data.habits.map(
        (h) =>
          `<div class="widget-row habit-widget-row"><span>${esc(h.title)}</span>${['Full', 'Min'].map((level) => `<button data-widget-check="habits" data-id="${esc(h.id)}" data-level="${level}" aria-label="${esc(h.title)} · ${level}" aria-pressed="${habitLevel(h, day) === level}">${level}</button>`).join('')}</div>`,
      ),
    }
  }
  if (id === 'day-plan') {
    const blocks = data[id]
      .filter((p) => p.due === day)
      .sort((a, b) => a.start.localeCompare(b.start))
    return {
      count: blocks.length,
      empty: 'No blocks scheduled today.',
      rows: blocks.map(
        (b) =>
          `<a class="widget-row" href="/day-plan"><time>${esc(b.start)}</time><span>${esc(b.title)}</span></a>`,
      ),
    }
  }
  const people = duePeople(data)
  return {
    count: people.length,
    empty: 'No follow-ups due this week.',
    rows: people.map(
      (p) =>
        `<a class="widget-row" href="/people"><span>${esc(p.title)}</span><small>${esc(dueLabel(p.due))}</small></a>`,
    ),
  }
}
export function widgetBoard(data) {
  const ids = selectedWidgets()
  return options
    .filter((o) => ids.includes(o.id))
    .map((o) => {
      const { count, rows, empty } = widgetRows(o.id, data)
      return `<section class="desk-card" data-widget="${o.id}" aria-label="${o.name} widget"><div class="widget-content"><h2><a href="/${o.id}">${icon(o.icon, 17)}<span>${o.name}</span><small>${count}</small>${icon('upRight', 14)}</a></h2><div class="widget-items">${rows.join('') || '<p>' + empty + '</p>'}</div></div></section>`
    })
    .join('')
}
