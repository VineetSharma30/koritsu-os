import { summary } from './summary.ts'
import { upcomingFollowUps } from '../../core/follow-ups.ts'
import type { BaseRecord, Workspace, Collection, OrganizerRecord } from '../../core/types.ts'
import { today, shift } from '../../core/dates.ts'
import { apps, appById, themes, collections } from '../../core/catalog.ts'
import {
  defaults,
  setHabitLevel,
  habitLevel,
  searchRecords,
  recordContact,
} from '../../core/records.ts'
import { profile, loginStyles, settingValues, validateSetting } from '../account/profile.ts'
const aliases: Record<string, string> = {
  home: 'today',
  overview: 'today',
  plan: 'day-plan',
  'weekly-review': 'review',
}
const types: Record<string, Collection> = {
  todo: 'tasks',
  task: 'tasks',
  habit: 'habits',
  goal: 'goals',
  project: 'projects',
  person: 'people',
  note: 'notes',
  block: 'day-plan',
}
const flagsByType = {
  tasks: ['due', 'priority', 'tag', 'details', 'next'],
  habits: ['tag', 'anchor', 'full', 'min'],
  goals: ['due', 'target', 'current', 'unit', 'details'],
  projects: ['due', 'status', 'details', 'next'],
  people: ['due', 'tag', 'details'],
  notes: ['tag', 'body'],
  'day-plan': ['due', 'start', 'end', 'tag'],
}
function tokens(input: string, partial = false) {
  const result = []
  let token = '',
    quote = '',
    escaped = false,
    start = -1
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (!quote && !escaped && /\s/.test(c)) {
      if (start !== -1) result.push({ value: token, start, end: i })
      start = -1
      token = ''
      continue
    }
    if (start === -1) start = i
    if (escaped) {
      token += c
      escaped = false
      continue
    }
    if (c === '\\') {
      escaped = true
      continue
    }
    if (quote) {
      if (c === quote) quote = ''
      else token += c
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      continue
    }
    token += c
  }
  if (!partial && (quote || escaped))
    throw Error('Close the quote or finish the escaped character.')
  if (start !== -1) result.push({ value: token, start, end: input.length })
  return result
}
const words = (input: string) => tokens(input).map((token) => token.value)
function parseDate(value: string) {
  if (value === 'today') return today()
  if (value === 'tomorrow') return shift(today(), 1)
  if (value === 'yesterday') return shift(today(), -1)
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !isNaN(Date.parse(value + 'T12:00:00')) &&
    shift(value, 0) === value
  )
    return value
  throw Error('Use today, tomorrow, or a date such as 2026-12-04.')
}
export class RecordMatches extends Error {
  readonly query: string
  readonly records: BaseRecord[]
  constructor(query: string, records: BaseRecord[]) {
    super('Choose a matching record.')
    this.query = query
    this.records = records
  }
}
function resolveRecord<T extends BaseRecord>(records: T[], query: string, selectedId?: string) {
  if (!query) throw Error('Enter an item title or ID. Use ls to see IDs.')
  const byId = records.find((x) => x.id === (selectedId || query))
  if (byId) return byId
  if (selectedId) throw Error('The selected record was removed.')
  const exact = records.filter((x) => x.title.toLowerCase() === query.toLowerCase())
  const found = exact.length
    ? exact
    : records.filter((x) => x.title.toLowerCase().includes(query.toLowerCase()))
  if (found.length === 1) return found[0]
  if (found.length) throw new RecordMatches(query, found)
  throw Error('No matching item.')
}
export const commandGroups = {
  Workspace: [
    ['whoami', 'Show the signed-in desktop profile.', 'whoami'],
    [
      'sudo',
      'Change a desktop setting with your profile password.',
      'sudo settings -login orbital',
    ],
    ['lock', 'Lock the current desktop session.', 'lock'],
    ['help', 'List commands or look up a command.', 'help progress'],
    ['open', 'Open an app.', 'open settings'],
    ['cd', 'Open an app by name.', 'cd projects'],
    ['ls', 'List apps or records in a collection.', 'ls tasks'],
    ['theme', 'List palettes or apply one.', 'theme olive'],
    ['desk', 'Show the desk summary.', 'desk -summary'],
    ['history', 'Show this session’s commands. Add -find to filter.', 'history -find agenda'],
    ['clear', 'Clear output and keep the desk summary.', 'clear'],
  ],
  Read: [
    ['agenda', 'Show the schedule, tasks and follow-ups for a date.', 'agenda -date tomorrow'],
    ['find', 'Search all records or one collection.', 'find "reading" -in notes'],
    ['show', 'Read one record by title or ID.', 'show tasks "Finish the project brief"'],
    ['overdue', 'List unfinished tasks past their due date.', 'overdue'],
    [
      'followups',
      'List contact check-ins and open client follow-ups. The default is seven days.',
      'followups -days 14',
    ],
  ],
  Create: [
    ['todo', 'Create a task.', 'todo "Pay rent" -due tomorrow -priority high -tag Finance'],
    ['task', 'Create a task (alias for todo).', 'task "Buy groceries" -due today'],
    ['habit', 'Create a daily habit.', 'habit "Stretch" -tag Wellness'],
    ['goal', 'Create a measurable goal.', 'goal "Read books" -target 12 -unit books'],
    ['project', 'Create a project.', 'project "Study plan" -status Planning'],
    ['person', 'Add a contact and follow-up.', 'person "Sam" -due tomorrow -details "Catch up"'],
    ['note', 'Create a note.', 'note "Reading list" -body "Add three books"'],
    [
      'block',
      'Add a time block to the day plan.',
      'block "Study" -due today -start 14:00 -end 15:00',
    ],
  ],
  Update: [
    ['done', 'Complete a task.', 'done "Task title"'],
    ['reopen', 'Reopen a completed task.', 'reopen "Pay rent"'],
    [
      'check',
      'Check in today. Choose a Full or Min version with -level.',
      'check "Habit title" -level min',
    ],
    ['reschedule', 'Change a task’s due date.', 'reschedule "Pay rent" -due tomorrow'],
    [
      'contact',
      'Record contact today and optionally set the next follow-up.',
      'contact "Maya Chen" -due tomorrow',
    ],
    [
      'progress',
      'Increase a goal’s progress up to its target.',
      'progress "Read 12 books this year" -by 1',
    ],
    [
      'status',
      'Move a project to Planning, In progress or Complete.',
      'status "Personal website" -to "In progress"',
    ],
    ['append', 'Add a new line to a note.', 'append "Reading list" -body "Try The Dispossessed"'],
  ],
}
const optionFlags: Record<string, string[]> = {
  desk: ['summary'],
  history: ['find'],
  agenda: ['date'],
  find: ['in'],
  followups: ['days'],
  check: ['level'],
  reschedule: ['due'],
  contact: ['due'],
  progress: ['by'],
  status: ['to'],
  append: ['body'],
}
const flagsFor = (name: string) =>
  Object.hasOwn(types, name)
    ? flagsByType[types[name]]
    : Object.hasOwn(optionFlags, name)
      ? optionFlags[name]
      : []
const flagOnlyCommands = new Set(['desk', 'agenda', 'history', 'followups'])
const dateChoices = ['today', 'tomorrow', 'yesterday']
const projectStates = ['Planning', 'In progress', 'Complete']
const priorityLevels = ['High', 'Medium', 'Low']
const flagValues: Record<string, string[]> = {
  date: dateChoices,
  due: dateChoices,
  priority: priorityLevels,
  status: projectStates,
  to: projectStates,
  level: ['full', 'min'],
  in: collections.map((app) => app.id),
}
export const commandFlags = (name: string) =>
  (name === 'sudo' ? Object.keys(settingValues) : flagsFor(name))
    .map((flag) => '-' + flag)
    .join(' ')
const commands = Object.values(commandGroups).flat()
const commandNames = commands.map(([name]) => name)
const usage = Object.fromEntries(commands.map(([name, , example]) => [name, example]))
export function completeCommand(input: string) {
  const match = /^(\s*)([a-z-]+)$/i.exec(input)
  if (!match) return null
  const hits = commandNames.filter((name) => name.startsWith(match[2].toLowerCase()))
  return hits.length === 1 ? match[1] + hits[0] + ' ' : null
}
export function suggestFlags(input: string) {
  const parts = tokens(input, true)
  const current = parts.at(-1)?.end === input.length ? parts.pop() : null
  const args = parts.map((part) => part.value),
    command = args.shift(),
    allowed = flagsFor(command)
  if (command === 'sudo' && args[0] === 'settings') {
    const prefix = current?.value || '',
      lead = input.slice(0, current?.start ?? input.length)
    let values, label
    if (args.length === 1) {
      label = 'Settings'
      values = Object.keys(settingValues).map((k) => '-' + k)
    } else if (
      args.length === 2 &&
      args[1].startsWith('-') &&
      Object.hasOwn(settingValues, args[1].slice(1))
    ) {
      label = 'Values for ' + args[1]
      values = settingValues[args[1].slice(1)]
    } else return null
    const choices = values
      .filter((v) => v.startsWith(prefix))
      .map((v) => ({ label: v, line: lead + v + ' ' }))
    return choices.length ? { label, choices } : null
  }
  if (!allowed.length) return null
  const start = current?.start ?? input.length,
    raw = input.slice(start),
    prefix = current?.value || ''
  const used = new Set()
  const firstFlag = args.findIndex((arg) => arg.startsWith('-'))
  const positional = firstFlag === -1 ? args : args.slice(0, firstFlag)
  const flagOnly = flagOnlyCommands.has(command)
  if (flagOnly && positional.length) return null
  const needsTitle = !flagOnly && !positional.join(' ').trim()
  if (needsTitle && firstFlag !== -1) return null
  const doubleDash = Object.hasOwn(types, command) || command === 'desk'
  const lead = input.slice(0, start)
  let pending = ''
  for (const arg of args.slice(positional.length)) {
    if (pending) {
      if (/^-[a-z]/i.test(arg)) return null
      pending = ''
      continue
    }
    const flag = arg.replace(/^--?/, '')
    if (!arg.startsWith('-') || (!doubleDash && arg.startsWith('--')) || !allowed.includes(flag))
      return null
    used.add(flag)
    if (flag !== 'summary') pending = flag
  }
  if (pending) {
    const values = Object.hasOwn(flagValues, pending) ? flagValues[pending] : []
    const choices = values
      .filter((value) => value.toLowerCase().startsWith(prefix.toLowerCase()))
      .map((value) => {
        const quote = /^["']/.test(raw) ? raw[0] : ''
        const word = quote
          ? quote + value + quote
          : !raw && value.includes(' ')
            ? '"' + value + '"'
            : value.replaceAll(' ', '\\ ')
        return { label: value, line: lead + word + ' ' }
      })
    return choices.length ? { label: 'Values for -' + pending, choices } : null
  }
  if (raw && !/^--?[a-z]*$/.test(raw)) return null
  const dash = raw.startsWith('--') ? '--' : '-'
  if (dash === '--' && !doubleDash) return null
  const choices = allowed
    .filter((flag) => !used.has(flag))
    .map((flag) => dash + flag)
    .filter((flag) => flag.startsWith(raw))
    .map((flag) => ({ label: flag, line: lead + flag + ' ' }))
  if (!choices.length) return null
  const label = needsTitle
    ? command === 'find'
      ? 'After search text'
      : 'After a title or name'
    : 'Flags'
  return { label, choices, preview: needsTitle }
}
export function suggestCommand(
  input: string,
  history: { command: string; error?: boolean }[],
  flags = suggestFlags(input),
) {
  if (!input.trim()) return ''
  const nameOnly = /^(\s*)([a-z-]+)$/i.exec(input)
  if (nameOnly) {
    const prefix = nameOnly[2].toLowerCase()
    if (commandNames.includes(prefix)) return ''
    const name = commandNames.find((name) => name.startsWith(prefix))
    return name ? nameOnly[1] + name + ' ' : ''
  }
  if (flags && !flags.preview) return flags.choices[0].line
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i]
    if (!entry.error && entry.command.startsWith(input) && entry.command.length > input.length)
      return entry.command
  }
  const token = /\S+$/.exec(input)
  if (!token) return ''
  const before = input.slice(0, token.index)
  let args
  try {
    args = words(before)
  } catch {
    return ''
  } // Still inside a quoted argument.
  const [command, ...argumentsSoFar] = args
  const prefix = token[0]
  let choices = []
  if (!argumentsSoFar.length) {
    if (command === 'sudo') choices = ['settings']
    else if (command === 'help') choices = commandNames
    else if (['open', 'cd', 'ls'].includes(command)) choices = apps.map((app) => app.id)
    else if (command === 'show') choices = collections.map((app) => app.id)
    else if (command === 'theme') choices = themes.map((theme) => theme.id)
  }
  const match = choices.find((choice) => choice.startsWith(prefix))
  return match && match !== prefix ? before + match + ' ' : ''
}
function flagValue(args: string[], flag: string, example: string) {
  const i = args.indexOf(flag)
  if (i < 0) return { query: args.join(' '), value: null }
  if (i !== args.length - 2 || !args[i + 1] || args[i + 1].startsWith('-')) throw Error(example)
  return { query: args.slice(0, i).join(' '), value: args[i + 1] }
}
function agenda(data: Workspace, date: string) {
  const dayPlan = data['day-plan']
    .filter((x) => x.due === date)
    .sort((a, b) => a.start.localeCompare(b.start))
  const tasks = data.tasks.filter((x) => x.due === date && !x.done && !x.personId)
  const followUps = upcomingFollowUps(data, date).filter((x) => x.due === date)
  const entries = [
    ...dayPlan.map((x) => (x.start ? x.start + '–' + x.end : 'Any time') + '  ' + x.title),
    ...tasks.map((x) => 'Task       ' + x.title),
    ...followUps.map((x) => 'Follow up  ' + x.title + (x.task ? ' · ' + x.detail : '')),
  ]
  return date + '\n' + (entries.join('\n') || 'Nothing scheduled.')
}
interface CommandContext {
  data: Workspace
  route: string
  commit: () => void
  navigate: (id: string) => void
  setTheme: (theme: string) => void
  lock: () => void
  history?: { command: string }[]
  selectedId?: string
  prepareBlock?: boolean
}
export function execute(raw: string, context: CommandContext) {
  const { data, route, commit, navigate, setTheme } = context
  const findRecord = <T extends BaseRecord>(records: T[], query: string) =>
    resolveRecord(records, query, context.selectedId)
  const [cmd, ...args] = words(raw.trim())
  if (!cmd) return ''
  if (cmd === 'whoami') {
    if (args.length) throw Error('Usage: whoami')
    const p = profile(data)
    return [
      ['Username', p.username],
      ['Display name', p.name],
      ['Host', 'koritsu'],
      ['Home', '/home/' + p.username],
      ['Login screen', loginStyles[p.style]],
      ['Session', 'Local desktop'],
    ]
      .map(([k, v]) => k.padEnd(15) + v)
      .join('\n')
  }
  if (cmd === 'lock') {
    if (args.length) throw Error('Usage: lock')
    context.lock()
    return 'Desktop locked.'
  }
  if (cmd === 'sudo') {
    if (!args.length || (args.length === 1 && args[0] === 'settings')) {
      return [
        'sudo settings -<setting> <value>',
        ...Object.entries(settingValues).map(
          ([k, values]) => ('-' + k).padEnd(13) + (values.join(', ') || 'quoted display name'),
        ),
      ].join('\n')
    }
    if (args.length !== 3 || args[0] !== 'settings' || !args[1].startsWith('-'))
      throw Error('Usage: sudo settings -<setting> <value>. Use help sudo for settings.')
    const key = args[1].slice(1),
      value = args[2]
    validateSetting(key, value)
    return { setting: { key, value } }
  }
  if (cmd === 'clear') return { clear: true }
  if (cmd === 'help') {
    if (args[0]) {
      const entry = commands.find(([name]) => name === args[0])
      return entry
        ? [entry[1], entry[2], commandFlags(entry[0])].filter(Boolean).join('\n')
        : 'No help entry. Type help for all commands.'
    }
    return (
      Object.entries(commandGroups)
        .map(
          ([group, entries]) =>
            group.toUpperCase() + '\n  ' + entries.map(([name]) => name).join('   '),
        )
        .join('\n\n') + '\n\nType help <command> for an example.'
    )
  }
  if (cmd === 'history') {
    const { query, value } = flagValue(args, '-find', usage.history)
    if (query) throw Error(usage.history)
    return (
      (context.history || [])
        .flatMap((entry, i) =>
          !value || entry.command.toLowerCase().includes(value.toLowerCase())
            ? [(i + 1).toString().padStart(3) + '  ' + entry.command]
            : [],
        )
        .join('\n') || (value ? 'No matching commands.' : 'No previous commands.')
    )
  }
  if (cmd === 'overdue' || cmd === 'followups') {
    let rows
    if (cmd === 'overdue') {
      if (args.length) throw Error(usage.overdue)
      rows = data.tasks.filter((t) => !t.done && t.due && t.due < today())
    } else {
      const { query, value } = flagValue(args, '-days', usage.followups)
      const days = value === null ? 7 : Number(value)
      if (query || (value !== null && !/^\d+$/.test(value)) || !Number.isSafeInteger(days))
        throw Error('Use -days with a nonnegative whole number.')
      const end = shift(today(), days)
      rows = upcomingFollowUps(data, /^\d{4}-/.test(end) ? end : '9999-12-31').map((f) => ({
        due: f.due,
        title: f.title + (f.task ? ' · ' + f.detail : ''),
      }))
    }
    return (
      rows
        .sort((a, b) => a.due.localeCompare(b.due))
        .map((r) => r.due + '  ' + r.title)
        .join('\n') || (cmd === 'overdue' ? 'No overdue tasks.' : 'No follow-ups in this period.')
    )
  }
  if (cmd === 'contact') {
    const { query, value } = flagValue(args, '-due', usage.contact)
    const person = findRecord(data.people, query),
      next = value ? parseDate(value) : person.cadence ? shift(today(), person.cadence) : ''
    recordContact(person, next)
    commit()
    return (
      'Contact recorded for ' + person.title + '.' + (next ? ' Next follow-up ' + next + '.' : '')
    )
  }
  if (cmd === 'progress') {
    const { query, value } = flagValue(args, '-by', usage.progress)
    const goal = findRecord(data.goals, query),
      amount = value === null ? 1 : Number(value)
    if (!Number.isFinite(amount) || amount <= 0) throw Error('Use -by with a positive number.')
    if (goal.current >= goal.target) return 'Goal already achieved.'
    goal.current = Math.min(goal.target, goal.current + amount)
    commit()
    return goal.title + ' · ' + goal.current + ' / ' + goal.target + ' ' + goal.unit
  }
  if (cmd === 'status') {
    const { query, value } = flagValue(args, '-to', usage.status)
    const status = projectStates.find((s) => s.toLowerCase() === value?.toLowerCase())
    if (!status) throw Error('Use -to with Planning, "In progress" or Complete.')
    const project = findRecord(data.projects, query)
    project.status = status
    commit()
    return project.title + ' · ' + status
  }
  if (cmd === 'append') {
    const { query, value } = flagValue(args, '-body', usage.append)
    if (!value?.trim()) throw Error(usage.append)
    const note = findRecord(data.notes, query)
    note.details = note.details ? note.details + '\n' + value : value
    note.updated = today()
    commit()
    return 'Updated ' + note.title + '.'
  }
  if (cmd === 'agenda') {
    const { query, value } = flagValue(args, '-date', usage.agenda)
    if (query) throw Error(usage.agenda)
    return agenda(data, value ? parseDate(value) : today())
  }
  if (cmd === 'find') {
    const { query, value } = flagValue(args, '-in', usage.find)
    const sources = value ? collections.filter((a) => a.id === value) : collections
    if (!query.trim() || !sources.length) throw Error(usage.find)
    const hits = searchRecords(data, query, sources).map(
      ({ app, record }) => app.id + '  ' + record.title + '  ·  ' + record.id,
    )
    return hits.join('\n') || 'No matching entries.'
  }
  if (cmd === 'show') {
    if (!collections.some((a) => a.id === args[0])) throw Error(usage.show)
    const r = findRecord(data[args[0]], args.slice(1).join(' '))
    const fields = Object.entries(r).filter(
      ([key, v]) => key !== 'title' && v !== '' && !(Array.isArray(v) && !v.length),
    )
    return [
      r.title,
      ...fields.map(([key, v]) => key.padEnd(12) + (Array.isArray(v) ? v.join(', ') : v)),
    ].join('\n')
  }
  if (cmd === 'reschedule') {
    const { query, value } = flagValue(args, '-due', usage.reschedule)
    if (!value || !query) throw Error(usage.reschedule)
    const due = parseDate(value),
      item = findRecord(data.tasks, query)
    item.due = due
    commit()
    return item.title + ' is due ' + due + '.'
  }
  if (cmd === 'reopen') {
    const item = findRecord(data.tasks, args.join(' '))
    if (!item.done) return 'Task is already open.'
    item.done = false
    item.completed = ''
    commit()
    return 'Reopened ' + item.title + '.'
  }
  if (cmd === 'desk') {
    if (args.length && !(args.length === 1 && ['-summary', '--summary'].includes(args[0])))
      throw Error(usage.desk)
    return summary(data)
      .map(([k, v]) => k.padEnd(22) + v)
      .join('\n')
  }
  if (cmd === 'cd' || cmd === 'open') {
    const id = aliases[args[0]] || args[0]
    if (!appById(id)) throw Error('Apps: ' + apps.map((x) => x.id).join(', '))
    navigate(id)
    return 'Requested ' + appById(id).label + '.'
  }
  if (cmd === 'ls') {
    const id = aliases[args[0]] || args[0] || route
    if (!appById(id)) throw Error('Unknown app. Use ls or cd <app>.')
    if (!Array.isArray(data[id])) return apps.map((a) => a.id).join('  ')
    return (
      data[id].map((x) => (x.done ? '[x] ' : '') + x.title + '  ·  ' + x.id).join('\n') ||
      'No entries yet.'
    )
  }
  if (cmd === 'theme') {
    const q = args.join(' ').toLowerCase(),
      theme = themes.find((t) => t.id === q || t.name.toLowerCase() === q)
    if (!q) return themes.map((t) => t.id + '  ' + t.name).join('\n')
    if (!theme) throw Error('Unknown theme. Type theme to see the choices.')
    setTheme(theme.id)
    return 'Theme set to ' + theme.name + '.'
  }
  if (cmd === 'done' || cmd === 'check') {
    const { query, value } =
      cmd === 'check' ? flagValue(args, '-level', usage.check) : { query: args.join(' ') }
    let response: string
    if (cmd === 'done') {
      const item = findRecord(data.tasks, query)
      if (item.done) return 'Already complete.'
      item.done = true
      item.completed = today()
      response = 'Completed ' + item.title + '.'
    } else {
      const item = findRecord(data.habits, query)
      const level =
        value === null
          ? 'Full'
          : ['Full', 'Min'].find((v) => v.toLowerCase() === value.toLowerCase())
      if (!level) throw Error('Use -level full or min.')
      if (habitLevel(item, today()) && (value === null || habitLevel(item, today()) === level))
        return 'Already checked in today.'
      setHabitLevel(item, today(), level)
      response = 'Checked in to ' + item.title + '.'
    }
    commit()
    return response
  }
  const type = types[cmd]
  if (!type) throw Error('Unknown command. Type help to see available commands.')
  const record = defaults(type),
    title = []
  const allowed = flagsByType[type]
  let i = 0
  while (i < args.length && !args[i].startsWith('-')) title.push(args[i++])
  record.title = title.join(' ').trim()
  if (!record.title) throw Error('Give the new item a title. ' + (usage[cmd] || usage.todo))
  while (i < args.length) {
    const flag = args[i++].replace(/^--?/, '')
    if (!allowed.includes(flag))
      throw Error('Supported flags: ' + allowed.map((f) => '-' + f).join(' '))
    if (i === args.length || /^-[a-z]/i.test(args[i]))
      throw Error('Missing value for -' + flag + '.')
    let v = args[i++]
    if (flag === 'due') v = parseDate(v)
    if (flag === 'priority' || flag === 'status') {
      const choices = flag === 'priority' ? priorityLevels : projectStates
      v = choices.find((c) => c.toLowerCase() === v.toLowerCase())
      if (!v) throw Error('Use ' + choices.join(', ') + '.')
    }
    if (flag === 'current' || flag === 'target') {
      const amount = Number(v)
      if (!Number.isFinite(amount) || amount < (flag === 'target' ? 1 : 0))
        throw Error('Enter a valid positive target or nonnegative progress.')
      Reflect.set(record, flag, amount)
      continue
    }
    if (['start', 'end'].includes(flag) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v))
      throw Error('Use 24-hour times, such as 09:00.')
    const key =
      flag === 'next'
        ? type === 'projects'
          ? 'nextStep'
          : 'nextAction'
        : flag === 'body'
          ? 'details'
          : flag
    record[key] = v
  }
  if (type === 'day-plan' && 'end' in record && record.end <= record.start)
    throw Error('End time must follow start time.')
  if (type === 'day-plan' && 'start' in record && context.prepareBlock) return { block: record }
  const destination: OrganizerRecord[] = data[type]
  destination.unshift(record)
  commit()
  return 'Added ' + appById(type).singular + ' “' + record.title + '”.'
}
