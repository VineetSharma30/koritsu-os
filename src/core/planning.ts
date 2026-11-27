import type { Workspace, DailyPlan, Block, Task, OrganizerRecord, Collection } from './types.ts'
import { today, shift } from './dates.ts'
import { uid, defaults } from './records.ts'

export const energyLevels = ['Low', 'Steady', 'High']
export function dayPlan(data: Pick<Workspace, 'dailyPlans'>, day: string): DailyPlan {
  return data.dailyPlans?.[day] || { rocks: [], energy: '', notes: '' }
}
function storeDay(data: Pick<Workspace, 'dailyPlans'>, day: string): DailyPlan {
  data.dailyPlans ??= {}
  return (data.dailyPlans[day] ??= { rocks: [], energy: '', notes: '' })
}
export function saveDayContext(
  data: Workspace,
  day: string,
  base: DailyPlan,
  changes: Pick<DailyPlan, 'energy' | 'notes'>,
) {
  const plan = storeDay(data, day)
  if (changes.energy && !energyLevels.includes(changes.energy))
    throw Error('Choose a listed energy level.')
  if (changes.notes.length > 2000) throw Error('Keep day notes within 2,000 characters.')
  const keys = (['energy', 'notes'] as const).filter((k) => changes[k] !== base[k])
  for (const k of keys)
    if (plan[k] !== base[k] && plan[k] !== changes[k])
      throw Error('This day changed in another window. Reopen the day details to review it.')
  for (const k of keys) plan[k] = changes[k]
}
export function saveRock(
  data: Workspace,
  day: string,
  id: string | null,
  title: string,
  before?: string,
) {
  title = title.trim()
  if (!title || title.length > 220) throw Error('Enter an outcome of up to 220 characters.')
  const rocks = storeDay(data, day).rocks
  if (id) {
    const rock = rocks.find((r) => r.id === id)
    if (!rock || (rock.title !== before && rock.title !== title))
      throw Error('This outcome changed. Reopen it to edit.')
    rock.title = title
  } else {
    if (rocks.length >= 3) throw Error('This day already has three Big Rocks.')
    rocks.push({ id: uid(), title, done: false })
  }
}
export function availableRocks(data: Workspace, day: string) {
  const ids = new Set(dayPlan(data, day).rocks.map((r) => r.id))
  return dayPlan(data, shift(day, -1)).rocks.filter((r) => !r.done && !ids.has(r.id))
}
export function carryRocks(data: Workspace, day: string) {
  const rocks = storeDay(data, day).rocks,
    available = availableRocks(data, day)
  const copies = available.slice(0, 3 - rocks.length)
  rocks.push(...copies.map((r) => ({ ...r })))
  return { added: copies.length, remaining: available.length - copies.length }
}
export function capture(data: Workspace, kind: string, text: string) {
  if (kind !== 'tasks' && kind !== 'notes' && kind !== 'habits')
    throw Error('Choose Task, Habit, or Note.')
  text = text.trim()
  if (!text) throw Error('Enter something to capture.')
  const first = text.split(/\r?\n/)[0],
    title = first.slice(0, 220)
  const details = kind === 'notes' || title !== text ? text : ''
  if (kind === 'tasks') {
    const task = { ...defaults('tasks'), title, details }
    data.tasks.unshift(task)
    return task
  }
  if (kind === 'habits') {
    const habit = { ...defaults('habits'), title, details }
    data.habits.unshift(habit)
    return habit
  }
  const note = { ...defaults('notes'), title, details }
  data.notes.unshift(note)
  return note
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const time = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, '0')).join(':')
export function overlaps(block: Block, blocks: Block[]) {
  return blocks
    .filter(
      (b) => b.id !== block.id && b.due === block.due && b.start < block.end && b.end > block.start,
    )
    .map((b) => ({
      id: b.id,
      title: b.title,
      start: b.start,
      end: b.end,
      minutes:
        Math.min(minutes(b.end), minutes(block.end)) -
        Math.max(minutes(b.start), minutes(block.start)),
    }))
}
export function freeSlot(
  blocks: Block[],
  day: string,
  start: string,
  duration: number,
  except = '',
  nextDayStart = 0,
) {
  const byDay = new Map<string, Block[]>()
  for (const block of blocks) {
    if (!block.start || block.id === except || block.due < day) continue
    const busy = byDay.get(block.due)
    if (busy) busy.push(block)
    else byDay.set(block.due, [block])
  }
  // After the last occupied day there is always a free slot.
  for (let n = 0; n <= blocks.length + 1; n++) {
    const due = shift(day, n)
    let from = n === 0 ? minutes(start) : nextDayStart
    if (n > 0 && from + duration > 1439) from = 0
    const busy = (byDay.get(due) || []).sort((a, b) => a.start.localeCompare(b.start))
    for (const b of busy) {
      if (from + duration <= minutes(b.start)) break
      from = Math.max(from, minutes(b.end))
    }
    if (from + duration <= 1439) return { due, start: time(from), end: time(from + duration) }
  }
}
export function scheduleTask(task: Task, blocks: Block[]) {
  const day = task.due && task.due > today() ? task.due : today()
  const now = new Date()
  let from =
    day === today()
      ? Math.max(540, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15)
      : 540
  return {
    taskId: task.id,
    title: task.title,
    tag: task.tag,
    ...freeSlot(
      blocks,
      from >= 1440 ? shift(day, 1) : day,
      from >= 1440 ? '09:00' : time(from),
      30,
      '',
      540,
    ),
  }
}

interface RecordEdit {
  kind: Collection
  base: OrganizerRecord
  fields: object
  existing?: boolean
  resolutions?: Record<string, { mine: unknown; current: unknown; use: string }>
  keepOverlap?: string
}
export function saveEditedRecord(
  workspace: Workspace,
  { kind, base, fields, existing = false, resolutions = {}, keepOverlap = '' }: RecordEdit,
) {
  const records: OrganizerRecord[] = workspace[kind]
  const latest = existing ? records.find((r) => r.id === base.id) : base
  if (!latest) throw Error('This item was removed in another window.')
  const next = { ...latest },
    conflicts = []
  for (const [key, mine] of Object.entries(fields)) {
    const fallback = kind === 'people' && key === 'cadence' ? 0 : ''
    const before: unknown = Reflect.get(base, key) ?? fallback,
      current: unknown = Reflect.get(latest, key) ?? fallback
    if (existing && mine === before) continue
    if (existing && current !== before && current !== mine) {
      const choice = resolutions[key]
      if (!choice || choice.current !== current || choice.mine !== mine) {
        conflicts.push({ key, mine, current })
        continue
      }
      if (choice.use === 'current') continue
    }
    Reflect.set(next, key, mine)
  }
  if (conflicts.length) return { conflicts }
  if (kind === 'tasks' && 'personId' in next && next.personId && !next.due)
    throw Error('Choose a date for the client follow-up.')
  if (kind === 'tasks' && !existing) {
    for (const key of ['sourceRock', 'sourceNote'] as const) {
      const source: unknown = Reflect.get(next, key)
      if (source && workspace.tasks.some((t) => t[key] === source))
        throw Error(
          'A task was already created from this item. Close this form and choose Open task.',
        )
    }
  }
  if (kind === 'day-plan') {
    if (!('start' in next)) throw Error('A time block needs start and end times.')
    if ((next.start || next.end) && (!next.start || next.start >= next.end)) throw Error('Enter both times, with the end after the start.')
    if (!existing && next.taskId && !workspace.tasks.some((t) => t.id === next.taskId))
      throw Error('The linked task was removed.')
    if (
      !existing &&
      workspace.tasks.some((t) => t.id === next.taskId && t.personId) &&
      workspace['day-plan'].some((b) => b.taskId === next.taskId)
    )
      throw Error('This follow-up already has a time block. Reopen Schedule to edit it.')
    if (
      !existing ||
      (['due', 'start', 'end'] as const).some((k) => next[k] !== Reflect.get(latest, k))
    ) {
      const collisions = overlaps(next, workspace[kind])
      const signature = JSON.stringify([next.due, next.start, next.end, collisions])
      if (collisions.length && keepOverlap !== signature) {
        return {
          collisions,
          signature,
          slot: freeSlot(
            workspace[kind],
            next.due,
            next.start,
            minutes(next.end) - minutes(next.start),
            next.id,
          ),
        }
      }
    }
  }
  if (kind === 'notes') Object.assign(next, { updated: today() })
  if (existing) Object.assign(latest, next)
  else records.unshift(next)
}
