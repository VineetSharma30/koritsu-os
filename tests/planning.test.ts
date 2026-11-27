import { workspace as fixture } from './fixtures.ts'
import { defaults } from '../src/core/records.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { freeSlot, overlaps, saveEditedRecord } from '../src/core/planning.ts'

const day = '2032-01-01'
const block = (id, start, end, due = day) => ({ id, title: id, start, end, due })

test('saving a draft keeps unrelated edits and rechecks a stale conflict choice', () => {
  const base = { ...defaults('tasks'), id: 'brief', title: 'Brief', due: day }
  const latest = { ...base, due: '2032-01-03' }
  const workspace = fixture({ tasks: [latest] })
  const edit: Parameters<typeof saveEditedRecord>[1] & { fields: { title: string; due: string } } =
    { kind: 'tasks', existing: true, base, fields: { title: 'New brief', due: day } }
  assert.equal(saveEditedRecord(workspace, edit), undefined)
  assert.equal(latest.due, '2032-01-03')
  edit.fields.due = '2032-01-05'
  const issue = saveEditedRecord(workspace, edit)
  assert.ok(issue && issue.conflicts)
  const { conflicts } = issue
  assert.deepEqual(conflicts, [{ key: 'due', mine: '2032-01-05', current: '2032-01-03' }])
  edit.resolutions = { due: { ...conflicts[0], use: 'mine' } }
  latest.due = '2032-01-04'
  const stale = saveEditedRecord(workspace, edit)
  assert.ok(stale && stale.conflicts)
  assert.equal(stale.conflicts[0].current, latest.due)
  assert.equal(latest.due, '2032-01-04')
})

test('older contacts can set a cadence without a false conflict', () => {
  const person = { id: 'maya', title: 'Maya' }
  const workspace = fixture({ people: [person] })
  assert.equal(
    saveEditedRecord(workspace, {
      kind: 'people',
      existing: true,
      base: { ...person },
      fields: { cadence: 14 },
    }),
    undefined,
  )
  assert.equal(workspace.people[0].cadence, 14)
})

test('next free time handles back-to-back blocks, midnight and exact boundaries', () => {
  const rows = [block('a', '09:00', '10:30'), block('b', '10:30', '11:15')]
  assert.equal(freeSlot(rows, day, '09:45', 30).start, '11:15')
  assert.deepEqual(overlaps(block('c', '11:15', '11:45'), rows), [])
  const late = [block('late', '23:00', '23:59'), block('early', '00:00', '00:05', '2032-01-02')]
  assert.deepEqual(freeSlot(late, day, '23:30', 30), {
    due: '2032-01-02',
    start: '00:05',
    end: '00:35',
  })
})

test('Keep both requires fresh consent if the list of conflicts changes', () => {
  const workspace = fixture({ 'day-plan': [block('a', '09:00', '10:30')] })
  const base = block('new', '09:30', '10:00'),
    edit = { kind: 'day-plan' as const, base, fields: base }
  const first = saveEditedRecord(workspace, edit)
  assert.ok(first && first.collisions)
  assert.equal(first.collisions[0].minutes, 30)
  workspace['day-plan'].push(block('b', '09:45', '10:15'))
  const second = saveEditedRecord(workspace, { ...edit, keepOverlap: first.signature })
  assert.ok(second && second.collisions)
  assert.deepEqual(
    second.collisions.map((c) => c.minutes),
    [30, 15],
  )
  assert.equal(workspace['day-plan'].length, 2)
  assert.equal(saveEditedRecord(workspace, { ...edit, keepOverlap: second.signature }), undefined)
  assert.equal(workspace['day-plan'].length, 3)
})
