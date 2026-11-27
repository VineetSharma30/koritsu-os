import { workspace, commandContext } from './fixtures.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { DB_KEY, initial } from '../src/core/workspace.ts'
import { execute, suggestFlags } from '../src/features/terminal/commands.ts'
import {
  authenticate,
  createAccount,
  endSession,
  signedIn,
} from '../src/features/account/session.ts'

test('sudo validates settings and prepares a change for the password dialog', () => {
  assert.deepEqual(execute('sudo settings -name "Aster Ray"', commandContext()), {
    setting: { key: 'name', value: 'Aster Ray' },
  })
  assert.throws(() => execute('sudo settings -login missing', commandContext()), /orbital/)
  assert.throws(() => execute('sudo settings -invalid x', commandContext()), /Use sudo settings/)
  assert.equal(suggestFlags('sudo settings -lo').choices[0].line, 'sudo settings -login ')
  assert.equal(
    suggestFlags('sudo settings -login h').choices[0].line,
    'sudo settings -login horizon ',
  )
})

test('a locked profile needs its password and whoami uses its public profile', async (t) => {
  function storage() {
    const values = new Map()
    return {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    }
  }
  for (const name of ['localStorage', 'sessionStorage']) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value: storage() })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else delete globalThis[name]
    })
  }
  const legacy = initial()
  legacy.people[0].title = 'Existing client'
  localStorage.setItem(DB_KEY, JSON.stringify(legacy))
  assert.equal(await createAccount('Aster', 'sample-passphrase', 'empty'), false)
  assert.deepEqual(JSON.parse(localStorage.getItem(DB_KEY)), legacy)
  assert.equal(await signedIn(), true)
  const result = execute(
    'whoami',
    commandContext(workspace({ profile: { displayName: 'Aster Ray', loginStyle: 'horizon' } })),
  )
  assert.ok(typeof result === 'string')
  assert.match(result, /Aster Ray/)
  assert.match(result, /Wallpaper Horizon/)
  assert.match(result, /\/home\/aster/)
  endSession()
  assert.equal(await signedIn(), false)
  await assert.rejects(authenticate('incorrect', true), /Incorrect password/)
  assert.equal(await signedIn(), false)
  await authenticate('sample-passphrase', true)
  assert.equal(await signedIn(), true)
})
