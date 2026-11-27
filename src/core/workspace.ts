import { accountKey, hosted } from './account-scope.ts'
import type { Workspace, Collection, Records } from './types.ts'
import { collections } from './catalog.ts'
import { today, shift } from './dates.ts'
const DB_KEY = accountKey('koritsu.workspace.v1')
export { DB_KEY }
export function initial(mode: 'empty' | 'demo' = 'demo'): Workspace {
  if (mode === 'empty')
    return {
      version: 1,
      theme: 'olive',
      tasks: [],
      habits: [],
      projects: [],
      goals: [],
      people: [],
      notes: [],
      'day-plan': [],
      review: {},
    }
  const day = today(),
    tomorrow = shift(day, 1),
    days = (n: number) => Array.from({ length: n }, (_, i) => shift(day, -i))
  return {
    version: 1,
    theme: 'olive',
    tasks: [
      { id: 'brief', title: 'Finish the project brief', tag: 'Work', priority: 'High', due: day },
      {
        id: 'reading',
        title: 'Plan next week’s reading',
        tag: 'Personal',
        priority: 'Medium',
        due: day,
      },
      { id: 'budget', title: 'Review monthly budget', tag: 'Finance', priority: 'Low', due: day },
    ].map((t) => ({ ...t, done: false, details: '', completed: '' })),
    habits: [
      { id: 'morning', title: 'Morning walk', tag: 'Wellness', days: days(5), icon: 'sunrise' },
      {
        id: 'read',
        title: 'Read 10 pages',
        tag: 'Learning',
        days: [-6, -5, -3, -2, -1].map((i) => shift(day, i)),
        icon: 'book',
      },
      { id: 'journal', title: 'Daily journal', tag: 'Mindfulness', days: days(3), icon: 'notes' },
    ],
    goals: [
      {
        id: 'books',
        title: 'Read 12 books this year',
        details: 'Track each book as I finish it.',
        current: 4,
        target: 12,
        unit: 'books',
        due: shift(day, 90),
      },
    ],
    projects: [
      {
        id: 'studio',
        title: 'Personal website',
        details: 'Design and launch a home for my work.',
        status: 'In progress',
        due: shift(day, 14),
      },
      {
        id: 'shelf',
        title: 'Home library',
        details: 'Organize the shelves and build a reading list.',
        status: 'Planning',
        due: shift(day, 28),
      },
    ],
    people: [
      {
        id: 'maya',
        title: 'Maya Chen',
        details: 'Catch up on the design project.',
        due: tomorrow,
        tag: 'Work',
        contacted: '',
      },
      {
        id: 'alex',
        title: 'Alex Rivera',
        details: 'Make plans for a weekend walk.',
        due: shift(day, 3),
        tag: 'Friend',
        contacted: '',
      },
    ],
    notes: [
      {
        id: 'ideas',
        title: 'Ideas for a slower morning',
        details: 'Leave the phone on the desk.\\nTake a walk before opening my inbox.'.replace(
          '\\n',
          '\n',
        ),
        tag: 'Personal',
        updated: day,
      },
    ],
    'day-plan': [
      { id: 'block1', title: 'Deep work', due: day, start: '09:00', end: '10:30', tag: 'Work' },
      {
        id: 'block2',
        title: 'Lunch & a walk',
        due: day,
        start: '12:30',
        end: '13:15',
        tag: 'Personal',
      },
    ],
    review: {},
  }
}
let lastStored: string | null = null
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

// Replay this tab's changes onto the latest version while holding the workspace lock.
function mergeFields<T extends object>(previous: T, next: T, current: T): T {
  const merged = { ...current }
  for (const key of Object.keys(next) as (keyof T)[]) {
    const before = previous[key],
      edit = next[key],
      latest = current[key]
    if (same(before, edit)) continue
    if (Array.isArray(edit) && (Array.isArray(before) || before === undefined)) {
      const old = new Set<unknown>(Array.isArray(before) ? before : [])
      const updated = new Set<unknown>(edit)
      const kept = (Array.isArray(latest) ? latest : []).filter(
        (value) => !old.has(value) || updated.has(value),
      )
      const added = edit.filter((value) => !old.has(value))
      Object.assign(merged, { [key]: [...new Set([...kept, ...added])] })
    } else merged[key] = edit
  }
  if (
    'days' in merged &&
    Array.isArray(merged.days) &&
    'minDays' in merged &&
    Array.isArray(merged.minDays)
  ) {
    const checked = new Set(merged.days)
    merged.minDays = merged.minDays.filter((day) => checked.has(day))
  }
  return merged
}

function mergeCollection<T extends { id: string }>(previous: T[], next: T[], current: T[]): T[] {
  const before = new Map(previous.map((r) => [r.id, r]))
  const edits = new Map(next.map((r) => [r.id, r]))
  const remoteIds = new Set(current.map((r) => r.id))
  const result = next.filter((r) => !before.has(r.id) && !remoteIds.has(r.id))
  for (const record of current) {
    const original = before.get(record.id),
      edit = edits.get(record.id)
    if (!original) result.push(record)
    else if (edit) result.push(mergeFields(original, edit, record))
  }
  return result
}

function mergeWorkspace(previous: Workspace, next: Workspace, current: Workspace): Workspace {
  const merged = { ...current, theme: previous.theme === next.theme ? current.theme : next.theme }
  for (const { id } of collections) {
    const updated = mergeCollection<Records[Collection]>(previous[id], next[id], current[id])
    Object.assign(merged, { [id]: updated })
  }
  merged.review = { ...current.review }
  for (const [week, notes] of Object.entries(next.review)) {
    if (!same(previous.review[week], notes))
      merged.review[week] = mergeFields(
        previous.review[week] || {},
        notes,
        current.review[week] || {},
      )
  }
  return merged
}
export function load(): Workspace {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      if (data.version === 1 && collections.every((a) => Array.isArray(data[a.id]))) {
        lastStored = raw
        return data
      }
    }
  } catch {}
  const data = initial(hosted && window.top?.koritsuAccount?.user?.user_metadata.starter !== 'demo' ? 'empty' : 'demo')
  try {
    lastStored = JSON.stringify(data)
    localStorage.setItem(DB_KEY, lastStored)
  } catch {}
  return data
}
export async function save(data: Workspace): Promise<Workspace> {
  const previous = lastStored
  const persist = () => {
    const latest = localStorage.getItem(DB_KEY)
    const remote: Workspace | undefined = latest ? JSON.parse(latest) : undefined
    if (remote && remote.restoreId !== data.restoreId) {
      lastStored = latest
      return remote
    }
    const result =
      remote && previous && latest !== previous
        ? mergeWorkspace(JSON.parse(previous), data, remote)
        : data
    const raw = JSON.stringify(result)
    localStorage.setItem(DB_KEY, raw)
    lastStored = raw
    return result
  }
  return globalThis.navigator?.locks
    ? navigator.locks.request(DB_KEY, { mode: 'exclusive' }, persist)
    : persist()
}
// Read, check and apply a user action under the same lock as ordinary saves.
export async function updateWorkspace<I>(
  expectedRestoreId: string | undefined,
  edit: (workspace: Workspace) => I,
) {
  const apply = () => {
    const workspace = load()
    if (workspace.restoreId !== expectedRestoreId)
      throw Error('The workspace was restored. Reopen this item to continue.')
    const issue = edit(workspace)
    if (!issue) {
      const raw = JSON.stringify(workspace)
      localStorage.setItem(DB_KEY, raw)
      lastStored = raw
    }
    return { workspace, issue }
  }
  return globalThis.navigator?.locks ? navigator.locks.request(DB_KEY, apply) : apply()
}
