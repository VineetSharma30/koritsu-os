import { shift, today } from './dates.ts'
import { defaults, recordContact } from './records.ts'
import type { Task, Person, Workspace } from './types.ts'

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export function validDay(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && shift(value, 0) === value
}

export function parsePromise(text: string, day = today()) {
  const match =
    /\s+(?:on\s+)?(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{4}-\d\d-\d\d)[.!]?$/i.exec(
      text.trim(),
    )
  if (!match) return { title: text.trim(), due: day }
  const token = match[1].toLowerCase()
  const index = weekdays.indexOf(token)
  const due =
    index >= 0
      ? shift(day, (index - new Date(day + 'T12:00:00').getDay() + 7) % 7)
      : token === 'today'
        ? day
        : token === 'tomorrow'
          ? shift(day, 1)
          : token
  return { title: text.trim().slice(0, match.index), due }
}

// Prefer a full contact name. A shared first name needs an explicit choice.
export function suggestClient(title: string, people: Person[]) {
  const words = (s: string) =>
    ' ' +
    s
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim() +
    ' '
  const recipient =
    /^(?:send|email|call|text|message)\s+([\p{Lu}][\p{L}\p{M}'’-]*(?:\s+[\p{Lu}][\p{L}\p{M}'’-]*)*)/u.exec(
      title.replace(/^\S+/, (word) => word.toLowerCase()),
    )?.[1]
  const sentence = words(recipient || title)
  const matches = people.filter(
    (p) =>
      sentence.includes(words(p.title)) || sentence.includes(words(p.title.trim().split(/\s+/)[0])),
  )
  if (recipient?.includes(' ')) {
    const exact = matches.filter((p) => words(p.title) === sentence)
    return { personId: exact.length === 1 ? exact[0].id : '', name: exact.length ? '' : recipient }
  }
  const full = matches.filter(
    (p) => p.title.trim().includes(' ') && sentence.includes(words(p.title)),
  )
  const candidates = full.length ? full : matches
  if (candidates.length)
    return { personId: candidates.length === 1 ? candidates[0].id : '', name: '' }
  return { personId: '', name: recipient || '' }
}

export interface PromiseCapture {
  text: string
  personId: string
  newName: string
  due: string
  conversation: string
  previousConversation?: string
}
export function captureFollowUp(data: Workspace, input: PromiseCapture) {
  const { title } = parsePromise(input.text)
  if (!title || title.length > 220) throw Error('Enter a follow-up of up to 220 characters.')
  if (!validDay(input.due)) throw Error('Choose a valid due date.')
  const note = input.conversation.trim()
  if (note.length > 2000) throw Error('Keep the conversation note within 2,000 characters.')
  let person = data.people.find((p) => p.id === input.personId)
  if (!input.personId) {
    const name = input.newName.trim()
    if (!name || name.length > 220) throw Error('Choose a contact or enter their name.')
    if (data.people.some((p) => p.title.trim().toLocaleLowerCase() === name.toLocaleLowerCase()))
      throw Error('A contact with that name exists. Choose them from the contact list.')
    person = { ...defaults('people'), title: name, tag: 'Client' }
    data.people.unshift(person)
  }
  if (!person) throw Error('This contact was removed. Choose another contact.')
  if (
    note &&
    note !== person.lastConversation &&
    (person.lastConversation || '') !== (input.previousConversation || '')
  )
    throw Error('The conversation note changed. Reopen capture to see the latest note.')
  if (note) person.lastConversation = note
  const task: Task = {
    ...defaults('tasks'),
    title,
    due: input.due,
    tag: 'Client',
    personId: person.id,
  }
  data.tasks.unshift(task)
  return task
}

export function followUpState(task: Task) {
  return task.done ? 'closed' : task.sentOn ? 'waiting' : 'owed'
}
export function followUpLabel(task: Task, person: Person) {
  switch (followUpState(task)) {
    case 'closed':
      return 'Closed'
    case 'waiting':
      return 'Waiting on ' + person.title
    case 'owed':
      return 'You owe ' + person.title
  }
}
export function upcomingFollowUps(data: Workspace, through = shift(today(), 7)) {
  const people = new Map(data.people.map((p) => [p.id, p]))
  const rows: { person: Person; task?: Task; due: string; title: string; detail: string }[] = []
  for (const person of data.people) {
    if (person.due && person.due <= through)
      rows.push({
        person,
        due: person.due,
        title: person.title,
        detail: person.details || person.tag || '',
      })
  }
  for (const task of data.tasks) {
    const person = task.personId && people.get(task.personId)
    if (person && !task.done && task.due <= through)
      rows.push({
        person,
        task,
        due: task.due,
        title: followUpLabel(task, person),
        detail: task.title,
      })
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due))
}
export function changeFollowUp(data: Workspace, id: string, action: 'send' | 'reply' | 'reopen') {
  const task = data.tasks.find((t) => t.id === id)
  const person = task && data.people.find((p) => p.id === task.personId)
  if (!task || !person) throw Error('This follow-up is no longer linked to a contact.')
  const state = followUpState(task)
  if (
    (action === 'send' && state !== 'owed') ||
    (action === 'reply' && state !== 'waiting') ||
    (action === 'reopen' && state !== 'closed')
  )
    throw Error('This follow-up changed. Check its current status.')
  if (action === 'send') task.sentOn = today()
  if (action !== 'reopen') recordContact(person, person.due || '')
  task.done = action === 'reply'
  task.completed = task.done ? today() : ''
}
export function snoozeFollowUp(data: Workspace, id: string, previous: Task, due: string) {
  if (!validDay(due)) throw Error('Choose a valid date.')
  const task = data.tasks.find((t) => t.id === id)
  if (!task?.personId || task.done || task.due !== previous.due || task.sentOn !== previous.sentOn)
    throw Error('This follow-up changed. Reopen it to choose a date.')
  task.due = due
}
