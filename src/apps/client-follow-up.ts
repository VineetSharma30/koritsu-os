import type { Task, Person } from '../core/types.ts'
import { dueLabel, fmt } from '../core/dates.ts'
import { followUpLabel, followUpState } from '../core/follow-ups.ts'
import { button } from '../ui/button.ts'
import { esc } from '../ui/html.ts'

export function followUpCard(task: Task, person: Person, showConversation = true) {
  const state = followUpState(task)
  const attr = `data-id="${esc(task.id)}"`
  const action = (id: string, label: string, icon: string) =>
    button(id, label, icon, 'button outline tiny', attr)
  return `<article class="client-promise" data-follow-up="${esc(task.id)}">
    <div class="promise-meta"><span class="promise-status" data-state="${state}">${esc(followUpLabel(task, person))}</span>
    <time datetime="${esc(task.due)}">${esc(dueLabel(task.due))}</time></div>
    <button class="card-name" data-action="edit" data-kind="tasks" ${attr}>${esc(task.title)}</button>
    ${showConversation && person.lastConversation ? `<p class="conversation"><b>Last conversation</b> ${esc(person.lastConversation)}</p>` : ''}
    ${task.sentOn ? `<small class="sent-date">Sent ${esc(fmt(task.sentOn, { month: 'short', day: 'numeric' }))}</small>` : ''}
    <div class="promise-actions">${
      state === 'closed'
        ? action('promise-reopen', 'Reopen', 'repeat')
        : (state === 'owed'
            ? action('promise-send', 'Mark sent', 'check')
            : action('promise-reply', 'Record reply', 'check')) +
          action('promise-snooze', 'Snooze', 'plan') +
          action('schedule-task', 'Schedule', 'plan')
    }</div>
  </article>`
}
