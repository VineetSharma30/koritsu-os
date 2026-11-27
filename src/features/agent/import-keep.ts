import type { Note } from '../../core/types.ts'
import { defaults } from '../../core/records.ts'
export async function keepNote(raw: unknown): Promise<Note> {
  if (!raw || typeof raw !== 'object')
    throw Error('Choose note JSON files from the Keep folder of Google Takeout.')
  const n = raw as Record<string, unknown>
  if (n.isTrashed || n.isDeleted) throw Error('This note is in the trash.')
  if (
    typeof n.title !== 'string' ||
    (typeof n.textContent !== 'string' && !Array.isArray(n.listContent))
  )
    throw Error('Choose a text or checklist note from Google Takeout.')
  const details =
    typeof n.textContent === 'string'
      ? n.textContent
      : (n.listContent as { text?: string; isChecked?: boolean }[])
          .map((i) => (i?.isChecked ? '☑ ' : '☐ ') + (typeof i?.text === 'string' ? i.text : ''))
          .join('\n')
  const title = (n.title.trim() || details.split('\n')[0] || 'Untitled Keep note').slice(0, 220)
  const source = JSON.stringify([n.createdTimestampUsec ?? '', title, details])
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
  return {
    ...defaults('notes'),
    title,
    details,
    tag: 'Google Keep',
    id: 'keep-' + Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join(''),
  }
}
