import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace, commandContext } from './fixtures.ts'
import {
  captureFollowUp,
  changeFollowUp,
  followUpLabel,
  followUpState,
  parsePromise,
  snoozeFollowUp,
  suggestClient,
} from '../src/core/follow-ups.ts'
import { defaults } from '../src/core/records.ts'
import { scheduleTask, saveEditedRecord } from '../src/core/planning.ts'
import { execute } from '../src/features/terminal/commands.ts'

const text = 'Send Anya the revised quote on Friday'
const input = {
  text,
  personId: '',
  newName: 'Anya',
  due: '2027-01-01',
  conversation: 'She asked for a two-phase quote.',
}

test('capture finds the local weekday across year boundaries and honours a date override', () => {
  assert.deepEqual(parsePromise(text, '2026-12-31'), {
    title: 'Send Anya the revised quote',
    due: '2027-01-01',
  })
  assert.equal(parsePromise(text, '2027-01-01').due, '2027-01-01')
  assert.equal(parsePromise(text, '2027-01-02').due, '2027-01-08')
  assert.equal(parsePromise('Send quote tomorrow', '2027-01-31').due, '2027-02-01')
  const data = workspace()
  assert.throws(() => captureFollowUp(data, { ...input, due: '2027-02-30' }), /date/)
  assert.equal(data.people.length, 0)
  assert.equal(captureFollowUp(data, { ...input, due: '2027-01-07' }).due, '2027-01-07')
})

test('contact suggestions require a choice for namesakes and detect an unlisted recipient', () => {
  const anya = { id: 'anya1', title: 'Anya Rao' },
    other = { id: 'anya2', title: 'Anya Shah' }
  assert.deepEqual(suggestClient(text, [anya]), { personId: anya.id, name: '' })
  assert.deepEqual(suggestClient(text, [anya, other]), { personId: '', name: '' })
  assert.equal(suggestClient('Send Anya Shah the quote', [anya, other]).personId, other.id)
  assert.deepEqual(suggestClient('Send Anya Shah the quote', [anya]), {
    personId: '',
    name: 'Anya Shah',
  })
  assert.deepEqual(
    suggestClient('Send Anya the brief from Maya', [{ id: 'maya', title: 'Maya' }]),
    { personId: '', name: 'Anya' },
  )
  assert.equal(suggestClient('Send Amélie the quote', []).name, 'Amélie')
})

test('one linked task survives snoozing, scheduling, sending, replying and reopening', () => {
  const data = workspace()
  const task = captureFollowUp(data, input),
    person = data.people[0]
  assert.equal(task.personId, person.id)
  assert.equal(person.lastConversation, input.conversation)
  assert.equal(followUpLabel(task, person), 'You owe Anya')
  const original = { ...task }
  snoozeFollowUp(data, task.id, original, '2027-01-04')
  assert.throws(() => snoozeFollowUp(data, task.id, original, '2027-01-09'), /changed/)
  const block = { ...defaults('day-plan'), ...scheduleTask(task, data['day-plan']) }
  saveEditedRecord(data, { kind: 'day-plan', base: block, fields: {} })
  assert.equal(data['day-plan'][0].taskId, task.id)
  assert.throws(
    () =>
      saveEditedRecord(data, { kind: 'day-plan', base: { ...block, id: 'another' }, fields: {} }),
    /already has/,
  )
  assert.throws(() => changeFollowUp(data, task.id, 'reply'), /changed/)
  changeFollowUp(data, task.id, 'send')
  assert.throws(() => changeFollowUp(data, task.id, 'send'), /changed/)
  assert.equal(followUpLabel(task, person), 'Waiting on Anya')
  assert.match(
    String(execute('agenda -date 2027-01-04', commandContext(data))),
    /Waiting on Anya · Send Anya the revised quote/,
  )
  assert.ok(task.sentOn)
  changeFollowUp(data, task.id, 'reply')
  assert.equal(followUpState(task), 'closed')
  assert.equal(person.contactDays?.length, 1)
  assert.ok(task.completed)
  execute('reopen "Send Anya the revised quote"', commandContext(data))
  assert.equal(followUpState(task), 'waiting')
  execute('done "Send Anya the revised quote"', commandContext(data))
  assert.equal(followUpState(task), 'closed')
  assert.deepEqual(
    data.tasks.map((t) => t.id),
    [task.id],
  )
})

test('capture respects contact edits and never creates a duplicate or dangling link', () => {
  const data = workspace({ people: [{ id: 'existing', title: 'Anya', details: 'Legacy contact' }] })
  assert.throws(() => captureFollowUp(data, input), /contact with that name/)
  assert.throws(() => captureFollowUp(data, { ...input, personId: 'removed' }), /removed/)
  captureFollowUp(data, { ...input, personId: 'existing' })
  assert.throws(
    () => captureFollowUp(data, { ...input, personId: 'existing', conversation: 'Stale edit' }),
    /note changed/,
  )
  captureFollowUp(data, { ...input, personId: 'existing', conversation: '' })
  assert.equal(data.people.length, 1)
  assert.equal(data.people[0].details, 'Legacy contact')
  assert.equal(data.people[0].lastConversation, input.conversation)
  assert.equal(data.tasks.length, 2)
})
