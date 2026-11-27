import { workspace, commandContext } from './fixtures.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  saveRock,
  carryRocks,
  dayPlan,
  saveDayContext,
  capture,
  saveEditedRecord,
} from '../src/core/planning.ts'
import { habitLevel, setHabitLevel, habitTotals, defaults } from '../src/core/records.ts'
import { execute } from '../src/features/terminal/commands.ts'

const yesterday = '2026-11-25',
  day = '2026-11-26'
test('unfinished outcomes carry once, independently, within three slots', () => {
  const data = workspace()
  for (const title of ['First', 'Second', 'Third']) saveRock(data, yesterday, null, title)
  const previous = dayPlan(data, yesterday).rocks
  previous[0].done = true
  for (const title of ['Fourth', 'Fifth']) saveRock(data, day, null, title)
  assert.deepEqual(carryRocks(data, day), { added: 1, remaining: 1 })
  assert.deepEqual(carryRocks(data, day), { added: 0, remaining: 1 })
  const rocks = dayPlan(data, day).rocks
  assert.equal(rocks[2].id, previous[1].id)
  rocks[2].done = true
  assert.equal(previous[1].done, false)
  assert.throws(() => saveRock(data, day, null, 'Fourth slot'), /three/)
})

test('day notes and energy are date-specific and merge independent changes', () => {
  const data = workspace(),
    base = dayPlan(data, day)
  saveDayContext(data, day, base, { energy: 'Low', notes: '' })
  saveDayContext(data, day, base, { energy: '', notes: 'Late return' })
  assert.deepEqual(dayPlan(data, day), { rocks: [], energy: 'Low', notes: 'Late return' })
  assert.equal(dayPlan(data, yesterday).notes, '')
  assert.throws(
    () => saveDayContext(data, day, base, { energy: 'High', notes: '' }),
    /another window/,
  )
})

test('old check-ins count as Full and switching level counts a day once', () => {
  const habit = { id: 'legacy', title: 'Legacy habit', days: [yesterday, day] }
  assert.equal(habitLevel(habit, day), 'Full')
  setHabitLevel(habit, day, 'Min')
  setHabitLevel(habit, day, 'Min')
  assert.deepEqual(habitTotals([habit], yesterday, day), { Full: 1, Min: 1 })
  setHabitLevel(habit, day, 'Full')
  assert.deepEqual(habitTotals([habit], day, day), { Full: 1, Min: 0 })
  setHabitLevel(habit, day, '')
  assert.deepEqual(habitTotals([habit], day, day), { Full: 0, Min: 0 })
})

test('capture preserves note text and conversion prevents duplicate tasks', () => {
  const data = workspace()
  const note = capture(data, 'notes', 'Book flights\nConfirm the dates first')
  assert.equal(note.title, 'Book flights')
  assert.match(note.details, /Confirm the dates first/)
  assert.throws(() => capture(data, 'tasks', '  '))
  assert.equal(data.tasks.length, 0)
  assert.equal(capture(data, 'tasks', 'Call Sam').title, 'Call Sam')
  capture(data, 'habits', 'Read before bed')
  assert.equal(data.habits[0].title, 'Read before bed')
  assert.equal(habitLevel(data.habits[0], day), '')
  for (const source of [{ sourceNote: note.id }, { sourceRock: 'outcome' }]) {
    const base = { ...defaults('tasks'), ...source, title: 'Confirm dates' }
    const edit = {
      kind: 'tasks' as const,
      base,
      fields: { title: base.title, nextAction: 'Check calendar' },
    }
    saveEditedRecord(data, edit)
    assert.equal(data.tasks[0].nextAction, 'Check calendar')
    assert.throws(() => saveEditedRecord(data, edit), /already created/)
  }
  assert.equal(data.notes.length, 1)
})

test('Terminal can set habit versions, log Min and save a project next step', () => {
  const data = workspace(),
    context = commandContext(data)
  execute('habit Walk -anchor "After lunch" -full "20 minutes" -min "One lap"', context)
  execute('check Walk -level min', context)
  assert.equal(data.habits[0].anchor, 'After lunch')
  assert.equal(data.habits[0].minDays.length, 1)
  execute('check Walk -level full', context)
  assert.equal(data.habits[0].days.length, 1)
  assert.equal(data.habits[0].minDays.length, 0)
  execute('project Trip -next "Confirm dates"', context)
  assert.equal(data.projects[0].nextStep, 'Confirm dates')
})
