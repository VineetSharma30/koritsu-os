import type { Workspace, Collection, OrganizerRecord } from '../core/types.ts'
export type FieldValue = string | number
interface EditIssue {
  conflicts?: { key: string; mine: FieldValue; current: FieldValue }[]
  collisions?: { title: string; start: string; end: string; minutes: number }[]
  signature?: string
  slot?: { due: string; start: string; end: string }
}
interface EditorState {
  kind: Collection
  existing: boolean
  base: OrganizerRecord
  restoreId?: string
  issue?: EditIssue
  keepOverlap?: string
  resolutions?: Record<string, { mine: FieldValue; current: FieldValue; use: string }>
  terminalLine?: { text: string }
}
export interface EditorForm extends HTMLFormElement {
  editState: EditorState
}
export interface PlanForm extends HTMLFormElement {
  generation?: string
  savePlan: (workspace: Workspace, values: Record<string, FormDataEntryValue>) => void
}
