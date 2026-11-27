import type { App, Collection } from './types.ts'

export const apps: App[] = [
  { id: 'today', label: 'Overview', icon: 'overview' },
  { id: 'day-plan', label: 'Day Plan', icon: 'plan', singular: 'block' },
  { id: 'tasks', label: 'Tasks', icon: 'tasks', singular: 'task' },
  { id: 'habits', label: 'Habits', icon: 'repeat', singular: 'habit' },
  { id: 'goals', label: 'Goals', icon: 'goals', singular: 'goal' },
  { id: 'projects', label: 'Projects', icon: 'projects', singular: 'project' },
  { id: 'people', label: 'People', icon: 'people', singular: 'person' },
  { id: 'notes', label: 'Notes', icon: 'notes', singular: 'note' },
  { id: 'review', label: 'Review', icon: 'review' },
  { id: 'agent', label: 'Agent Manager', icon: 'chat' },
  { id: 'terminal', label: 'Terminal', icon: 'terminal' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]
export const themes = [
  { id: 'olive', name: 'Olive Dusk', colors: ['#252d23', '#687b54', '#c5d397'] },
  { id: 'blue', name: 'Blue Hour', colors: ['#222c3a', '#5c7599', '#a1bddf'] },
  { id: 'ember', name: 'Red August', colors: ['#382624', '#99664d', '#e3b18e'] },
  { id: 'rose', name: 'Rose', colors: ['#32252d', '#8a6374', '#d6adbf'] },
  { id: 'teal', name: 'Teal', colors: ['#172d2c', '#477b71', '#9acfc0'] },
]
const appIndex = new Map<string, App>(apps.map((app) => [app.id, app]))
export const appById = (id: string) => appIndex.get(id)
export const collections = apps.filter(
  (app): app is App & { id: Collection; singular: string } => !!app.singular,
)
export const followUpCadences = new Map([
  [0, 'Manual'],
  [7, 'Every week'],
  [14, 'Every two weeks'],
  [30, 'Every 30 days'],
  [90, 'Every 90 days'],
])

export function isCollection(id: string): id is Collection {
  return !!appIndex.get(id)?.singular
}
