import test from 'node:test'
import assert from 'node:assert/strict'
import { DB_KEY, load, save } from '../src/core/workspace.ts'

test('concurrent saves keep remote edits, habit dates and restored workspaces', async (t) => {
  const values = new Map<string, string>()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const local = load(),
    remote = structuredClone(local)
  local.tasks[0].title = 'Edited locally'
  remote.tasks[0].details = 'Changed in another window'
  local.habits[0].days.push('2030-04-01')
  remote.habits[0].days.push('2030-04-02')
  remote.habits[0].minDays = ['2030-04-02']
  remote.dailyPlans = { '2030-04-01': { rocks: [], notes: 'Evening only', energy: 'Low' } }
  values.set(DB_KEY, JSON.stringify(remote))
  const merged = await save(local)
  assert.equal(merged.tasks[0].title, 'Edited locally')
  assert.equal(merged.tasks[0].details, remote.tasks[0].details)
  assert.deepEqual(merged.dailyPlans, remote.dailyPlans)
  assert.ok(merged.habits[0].days.includes('2030-04-01'))
  assert.ok(merged.habits[0].days.includes('2030-04-02'))
  assert.deepEqual(merged.habits[0].minDays, ['2030-04-02'])
  remote.restoreId = 'restored'
  values.set(DB_KEY, JSON.stringify(remote))
  assert.deepEqual(await save(merged), remote)
})
