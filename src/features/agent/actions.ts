import type { Collection, OrganizerRecord, Workspace } from '../../core/types.ts'
import { appById, isCollection } from '../../core/catalog.ts'
import { defaults, setHabitLevel } from '../../core/records.ts'
import { parsePromise, validDay } from '../../core/follow-ups.ts'
import { overlaps, saveRock, dayPlan, saveDayContext } from '../../core/planning.ts'
import { today, weekStart } from '../../core/dates.ts'

export type Operation =
  | 'create'
  | 'list'
  | 'complete'
  | 'check'
  | 'progress'
  | 'rename'
  | 'reschedule'
  | 'rock'
  | 'day-note'
  | 'review'
export interface Action {
  op: Operation
  collection: Collection
  title?: string
  date?: string
  start?: string
  end?: string
  body?: string
  amount?: number
  level?: 'Min' | 'Full'
}
export interface Result {
  text: string
  collection?: Collection
  id?: string
}
const names: Record<string, Collection> = {
  task: 'tasks',
  habit: 'habits',
  goal: 'goals',
  project: 'projects',
  contact: 'people',
  person: 'people',
  note: 'notes',
  meeting: 'day-plan',
  event: 'day-plan',
}
const dates =
  /\b(?:on\s+)?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/i
const validTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const ops: Operation[] = [
  'create',
  'list',
  'complete',
  'check',
  'progress',
  'rename',
  'reschedule',
  'rock',
  'day-note',
  'review',
]
export function validateAction(raw: unknown): Action {
  if (!raw || typeof raw !== 'object') throw Error('The assistant returned an unreadable action.')
  const a = raw as Action
  if (!ops.includes(a.op) || !isCollection(a.collection)) throw Error('This action is unavailable.')
  for (const key of ['title', 'body', 'date', 'start', 'end'] as const)
    if (a[key] !== undefined && typeof a[key] !== 'string') throw Error('Invalid action field.')
  if (a.op !== 'list' && !a.title?.trim()) throw Error('Give the item a name.')
  if ((a.title?.length || 0) > 220 || (a.body?.length || 0) > 2000)
    throw Error('Shorten the title or details.')
  if (a.date && !validDay(a.date)) throw Error('Use a valid calendar date.')
  if ((a.op === 'reschedule' || (a.op === 'create' && a.collection === 'day-plan')) && !a.date)
    throw Error('Which date should I use? Include it with the request.')
  if (a.start || a.end) {
    if (
      a.collection !== 'day-plan' ||
      !validTime(a.start || '') ||
      !validTime(a.end || '') ||
      a.start >= a.end
    )
      throw Error('Use a start and end on the same day, with the end after the start.')
  }
  if (a.level && !['Min', 'Full'].includes(a.level)) throw Error('Choose Full or Min.')
  if (a.amount !== undefined && (!Number.isFinite(a.amount) || a.amount <= 0))
    throw Error('Use a positive amount.')
  return a
}
function timeValue(input: string) {
  const m = /^(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/i.exec(input.trim())
  if (!m) throw Error('Use a time such as 3pm or 15:00.')
  let hour = Number(m[1])
  if (m[3]) {
    if (!hour || hour > 12) throw Error('Use a valid 12-hour time.')
    hour = (hour % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)
  }
  const result = String(hour).padStart(2, '0') + ':' + (m[2] || '00')
  if (!validTime(result)) throw Error('Use a valid time.')
  return result
}
function dated(text: string, day: string) {
  const match = dates.exec(text)
  return {
    title: match
      ? (text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length))
          .replace(/\s+/g, ' ')
          .trim()
      : text.trim(),
    date: match ? parsePromise('item ' + match[1], day).due : undefined,
  }
}
export function interpret(input: string, day = today()): Action | undefined {
  const text = input
    .trim()
    .replace(/^please\s+/i, '')
    .replace(/[.!?]+$/, '')
  let m: RegExpExecArray | null
  if ((m = /^rename (task|habit|goal|project|contact|note|event) (.+?) to (.+)$/i.exec(text)))
    return { op: 'rename', collection: names[m[1].toLowerCase()], title: m[2], body: m[3] }
  if (
    (m = /^(?:reschedule|move) (task|goal|project|contact|event|meeting) (.+?) to (.+)$/i.exec(
      text,
    ))
  ) {
    const when = dated(m[3], day)
    if (when.title || !when.date) throw Error('Use a date such as tomorrow or YYYY-MM-DD.')
    return { op: 'reschedule', collection: names[m[1].toLowerCase()], title: m[2], date: when.date }
  }
  if ((m = /^(?:advance|increment) goal (.+?)(?: by (\d+))?$/i.exec(text)))
    return { op: 'progress', collection: 'goals', title: m[1], amount: Number(m[2] || 1) }
  if (
    (m =
      /^(?:show|list|what(?:’s|'s| is| are))\s+(?:on\s+)?(?:my\s+)?(tasks|notes|habits|goals|projects|contacts|people|agenda|calendar|schedule|day plan)\b(.*)$/i.exec(
        text,
      ))
  ) {
    const key = m[1].toLowerCase()
    return {
      op: 'list',
      collection: isCollection(key) ? key : key === 'contacts' ? 'people' : 'day-plan',
      date: dated(m[2], day).date,
    }
  }
  if ((m = /^(?:complete|finish|mark done)\s+(?:the\s+)?(?:task\s+)?(.+)$/i.exec(text)))
    return { op: 'complete', collection: 'tasks', title: m[1] }
  if ((m = /^(?:check in|log habit|check off habit)\s+(.+?)(?:\s+(min|full))?$/i.exec(text)))
    return {
      op: 'check',
      collection: 'habits',
      title: m[1],
      level: m[2]?.toLowerCase() === 'min' ? 'Min' : 'Full',
    }
  if ((m = /^(?:add |set )?(big rock|day note|weekly review)\s*:\s*(.+)$/is.exec(text)))
    return {
      op: ({ 'big rock': 'rock', 'day note': 'day-note', 'weekly review': 'review' } as const)[
        m[1].toLowerCase()
      ],
      collection: 'notes',
      title: m[2],
    }
  if ((m = /^(?:remind me to|add (?:a )?task(?: to)?:?|task:)\s+(.+)$/i.exec(text)))
    return { op: 'create', collection: 'tasks', ...dated(m[1], day) }
  if (
    (m =
      /^(?:(?:add|create|save|start|make)\s+(?:a |an |the )?)?(note|habit|project|goal|contact|person)\s*[: ]\s*(.+)$/is.exec(
        text,
      ))
  )
    return { op: 'create', collection: names[m[1].toLowerCase()], title: m[2].trim() }
  const eventIntro = /^(?:i(?: have|'ve got|’ve got)|schedule|book|add|create)\s+(?:an? )?/i
  const eventText = text.replace(eventIntro, '')
  const isEvent = eventIntro.test(text)
    ? /^(?:[\w'-]+\s+){0,3}(?:meeting|appointment|event|call)\b/i.test(eventText)
    : /^(?:meeting|appointment|event|call)\b/i.test(eventText)
  if (isEvent) {
    const parsed = dated(eventText, day)
    const times =
      /\b(?:at|from)\s+(\d{1,2}(?::\d\d)?\s*(?:am|pm)?)(?:\s*(?:to|until|[-–])\s*(\d{1,2}(?::\d\d)?\s*(?:am|pm)?))?\b/i.exec(
        parsed.title,
      )
    const length = /\s+for\s+(\d+)\s*(minutes?|mins?|hours?|hrs?)\b/i.exec(parsed.title)
    const title = parsed.title
      .replace(times?.[0] || '\0', '')
      .replace(length?.[0] || '\0', '')
      .trim()
    if (!parsed.date)
      throw Error('Which day is the meeting? Try “Meeting with Sam tomorrow at 3pm”.')
    if (
      /\b(?:next|last|every|recurring|except|instead|cancelled|canceled|not|might|maybe|if|no|missed|had|hadn’t|didn’t|was)\b/i.test(
        text,
      ) ||
      input.includes('?')
    )
      return
    if (!times && /\b(?:at|from|until|noon|midnight|\d{1,2}(?::\d\d|\s*[ap]m))\b/i.test(title))
      throw Error('Use “at 3pm” or “from 14:00 to 15:00” for a timed meeting.')
    let start = '',
      end = ''
    if (times) {
      start = timeValue(times[1])
      const minutes =
        Number(start.slice(0, 2)) * 60 +
        Number(start.slice(3)) +
        (length ? Number(length[1]) * (/^h/i.test(length[2]) ? 60 : 1) : 30)
      end = times[2]
        ? timeValue(times[2])
        : String(Math.floor(minutes / 60)).padStart(2, '0') +
          ':' +
          String(minutes % 60).padStart(2, '0')
    }
    return validateAction({
      op: 'create',
      collection: 'day-plan',
      title: title[0].toUpperCase() + title.slice(1),
      date: parsed.date,
      start,
      end,
    })
  }
}
export function executeAction(w: Workspace, raw: Action, day = today()): Result {
  const a = validateAction(raw),
    kind = a.collection,
    records = w[kind],
    label = appById(kind)!.label
  const title = a.title?.trim() || '',
    due = a.date || day
  if (a.op === 'list') {
    const items = records.filter(
      (r) =>
        !a.date ||
        ('due' in r && r.due === due) ||
        ('updated' in r && r.updated === due) ||
        ('days' in r && r.days.includes(due)),
    )
    return {
      text: items.length
        ? label +
          ' (' +
          items.length +
          ')\n' +
          items
            .slice(0, 30)
            .map(
              (r) =>
                '• ' +
                r.title +
                ('start' in r ? ' · ' + (r.start || 'Any time') : '') +
                ('due' in r && r.due ? ' · ' + r.due : '') +
                ('done' in r && r.done ? ' · Done' : ''),
            )
            .join('\n')
        : 'No matching ' + label.toLowerCase() + '.',
    }
  }
  if (a.op === 'rock') {
    saveRock(w, due, null, title)
    return { text: 'Added “' + title + '” to Big Rocks for ' + due + '.' }
  }
  if (a.op === 'day-note') {
    const base = dayPlan(w, due)
    saveDayContext(w, due, base, {
      energy: base.energy,
      notes: [base.notes, title].filter(Boolean).join('\n'),
    })
    return { text: 'Added to day notes for ' + due + '.' }
  }
  if (a.op === 'review') {
    const week = weekStart(due),
      r = (w.review[week] ??= {})
    r.wins = [r.wins, title].filter(Boolean).join('\n')
    return { text: 'Added to this week’s wins for ' + week + '.' }
  }
  const matches = records.filter((r) => r.title.toLowerCase() === title.toLowerCase())
  if (a.op === 'create') {
    const r = { ...defaults(kind), title, details: a.body || '' }
    if ('due' in r && a.date) r.due = a.date
    if ('target' in r && a.amount) r.target = a.amount
    if ('start' in r) {
      r.start = a.start || ''
      r.end = a.end || ''
      const duplicate = w['day-plan'].find(
        (b) =>
          b.title.toLowerCase() === title.toLowerCase() &&
          b.due === r.due &&
          b.start === r.start &&
          b.end === r.end,
      )
      if (duplicate)
        return { text: 'Already in Day Plan for ' + due + '.', collection: kind, id: duplicate.id }
      if (overlaps(r, w['day-plan']).length)
        throw Error('That time overlaps another block. Choose another time.')
    }
    const list: OrganizerRecord[] = records
    list.unshift(r)
    return {
      text:
        'Added “' +
        title +
        '” to ' +
        label +
        ('due' in r && r.due ? ' for ' + r.due : '') +
        ('start' in r ? (r.start ? ' · ' + r.start + '–' + r.end : ' · time unspecified') : '') +
        '.',
      collection: kind,
      id: r.id,
    }
  }
  if (matches.length !== 1)
    throw Error(
      matches.length
        ? 'More than one item has that name. Open ' + label + ' to choose one.'
        : 'I couldn’t find “' + title + '” in ' + label + '. Use the exact title.',
    )
  const r = matches[0]
  if (a.op === 'complete' && 'done' in r) {
    r.done = true
    r.completed ||= day
  } else if (a.op === 'check' && 'days' in r) setHabitLevel(r, due, a.level || 'Full')
  else if (a.op === 'progress' && 'current' in r)
    r.current = Math.min(r.target, r.current + (a.amount || 1))
  else if (a.op === 'rename' && a.body?.trim() && a.body.trim().length <= 220)
    r.title = a.body.trim()
  else if (a.op === 'reschedule' && 'due' in r) {
    if ('start' in r) {
      const block = { ...r, due, start: a.start || r.start, end: a.end || r.end }
      if (overlaps(block, w['day-plan']).length) throw Error('That time overlaps another block.')
      Object.assign(r, block)
    } else r.due = due
  } else throw Error('This action does not apply to this item.')
  return { text: 'Updated “' + r.title + '” in ' + label + '.', collection: kind, id: r.id }
}
