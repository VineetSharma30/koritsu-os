import type { Workspace } from '../src/core/types.ts'
export function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    version: 1,
    theme: 'olive',
    tasks: [],
    habits: [],
    goals: [],
    projects: [],
    people: [],
    notes: [],
    'day-plan': [],
    review: {},
    ...overrides,
  }
}
export function commandContext(data = workspace()) {
  return { data, route: 'terminal', commit() {}, navigate() {}, setTheme() {}, lock() {} }
}
