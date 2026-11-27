import type {
  BaseRecord,
  Workspace,
  Records,
  Collection,
  Habit,
  HabitLevel,
  Person,
} from './types.ts'
import { collections } from './catalog.ts'
import { today, shift } from './dates.ts'
export function searchRecords(data: Workspace, query: string, sources = collections) {
  const term = query.trim().toLowerCase()
  if (!term) return []
  return sources.flatMap((app) =>
    data[app.id]
      .filter((record) =>
        [record.title, record.details, record.tag].some((value) =>
          value?.toLowerCase().includes(term),
        ),
      )
      .map((record) => ({ app, record })),
  )
}
export function streak(habit: Habit) {
  const set = new Set(habit.days)
  let day = today(),
    count = 0
  if (!set.has(day)) day = shift(day, -1)
  while (set.has(day)) {
    count++
    day = shift(day, -1)
  }
  return count
}
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2)
const factories: { [K in Collection]: (base: BaseRecord) => Records[K] } = {
  tasks: (base) => ({
    ...base,
    due: today(),
    tag: 'Personal',
    priority: 'Medium',
    done: false,
    completed: '',
    nextAction: '',
  }),
  habits: (base) => ({
    ...base,
    tag: 'Personal',
    days: [],
    minDays: [],
    icon: 'leaf',
    anchor: '',
    full: '',
    min: '',
  }),
  goals: (base) => ({ ...base, current: 0, target: 10, unit: 'steps', due: '' }),
  projects: (base) => ({ ...base, status: 'Planning', due: '', nextStep: '' }),
  people: (base) => ({ ...base, tag: 'Friend', due: '', contacted: '', cadence: 0 }),
  notes: (base) => ({ ...base, tag: 'Personal', updated: today() }),
  'day-plan': (base) => ({ ...base, due: today(), start: '09:00', end: '10:00', tag: 'Personal' }),
}

export function defaults<K extends Collection>(id: K): Records[K] {
  return factories[id]({ id: uid(), title: '', details: '' })
}
export function activeTasks(data: Pick<Workspace, 'tasks'>) {
  const day = today()
  return data.tasks.filter((task) => !task.done && task.due && task.due <= day)
}
export function duePeople(data: Pick<Workspace, 'people'>) {
  const limit = shift(today(), 7)
  return data.people
    .filter((person) => person.due && person.due <= limit)
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
}
export function habitLevel(habit: Habit, day: string): HabitLevel {
  if (!habit.days.includes(day)) return ''
  return habit.minDays?.includes(day) ? 'Min' : 'Full'
}
export function setHabitLevel(habit: Habit, day: string, level: string) {
  if (!['', 'Full', 'Min'].includes(level)) throw Error('Choose Full or Min.')
  habit.days = habit.days.filter((d) => d !== day)
  if (level) habit.days.push(day)
  const checked = new Set(habit.days)
  habit.minDays = (habit.minDays || []).filter((d) => d !== day && checked.has(d))
  if (level === 'Min') habit.minDays.push(day)
}
export function toggleHabit(habit: Habit, day: string) {
  setHabitLevel(habit, day, habitLevel(habit, day) ? '' : 'Full')
}
export function habitTotals(habits: Habit[], start: string, end: string) {
  const totals = { Full: 0, Min: 0 }
  for (const habit of habits) {
    const minimum = new Set(habit.minDays)
    for (const day of new Set(habit.days)) {
      if (day >= start && day <= end) totals[minimum.has(day) ? 'Min' : 'Full']++
    }
  }
  return totals
}
export function recordContact(person: Person, next = '') {
  const day = today()
  person.contactDays = [
    ...new Set([...(person.contactDays || (person.contacted ? [person.contacted] : [])), day]),
  ]
  person.contacted = day
  person.due = next
}
