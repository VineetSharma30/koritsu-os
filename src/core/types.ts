export interface BaseRecord {
  id: string
  title: string
  details?: string
  tag?: string
}

export interface Task extends BaseRecord {
  due: string
  priority: string
  done: boolean
  completed?: string
  nextAction?: string
  sourceRock?: string
  sourceNote?: string
  personId?: string
  sentOn?: string
}
export interface Habit extends BaseRecord {
  days: string[]
  minDays?: string[]
  icon?: string
  anchor?: string
  full?: string
  min?: string
}
export interface Goal extends BaseRecord {
  current: number
  target: number
  unit: string
  due: string
}
export interface Project extends BaseRecord {
  status: string
  due: string
  nextStep?: string
}
export interface Person extends BaseRecord {
  due?: string
  contacted?: string
  cadence?: number
  contactDays?: string[]
  lastConversation?: string
}
export interface Note extends BaseRecord {
  updated: string
}
export interface Block extends BaseRecord {
  due: string
  start: string
  end: string
  taskId?: string
}
export interface Records {
  tasks: Task
  habits: Habit
  goals: Goal
  projects: Project
  people: Person
  notes: Note
  'day-plan': Block
}
export type Collection = keyof Records
export type OrganizerRecord = Records[Collection]
export type AppId = Collection | 'today' | 'review' | 'settings' | 'terminal' | 'agent'
export interface App {
  id: AppId
  icon: string
  label: string
  singular?: string
}
export type HabitLevel = '' | 'Full' | 'Min'
export interface BigRock {
  id: string
  title: string
  done: boolean
}
export interface DailyPlan {
  rocks: BigRock[]
  energy: string
  notes: string
}
export interface Bounds {
  x: number
  y: number
  w: number
  h: number
}
export interface Desk {
  windows: { id: string; bounds: Bounds }[]
  active: string
  stack: string[]
  page: boolean
  tiled: boolean
}
export type SavedDesk = Desk & { id: string; name: string }
export type Workspace = { [K in Collection]: Records[K][] } & {
  version: 1
  theme: string
  restoreId?: string
  dailyPlans?: Record<string, DailyPlan>
  profile?: { displayName?: string; loginStyle?: string }
  review: Record<string, Record<string, string>>
  deskLayouts?: SavedDesk[]
}
