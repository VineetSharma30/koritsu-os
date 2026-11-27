import { accountKey } from '../../core/account-scope.ts'
export const draftPrefix = accountKey('koritsu.review-draft.v1.')
export const reviewFields = ['wins', 'lessons', 'next']
const temporary = new Map<string, string>()
const fieldKey = (week: string, field: string) => draftPrefix + week + '.' + field

export function reviewDraft(week: string) {
  const draft: Record<string, string> = {}
  for (const field of reviewFields) {
    const key = fieldKey(week, field)
    let value: string | null | undefined = temporary.get(key)
    if (value === undefined) {
      try {
        value = localStorage.getItem(key)
      } catch {}
    }
    if (value != null) draft[field] = value
  }
  return draft
}

export function writeDraft(week: string, field: string, value: string) {
  const key = fieldKey(week, field)
  try {
    localStorage.setItem(key, value)
    temporary.delete(key)
    return true
  } catch {
    temporary.set(key, value)
    return false
  }
}

export function draftStatus(week: string) {
  if (reviewFields.some((field) => temporary.has(fieldKey(week, field))))
    return 'Draft in this window only'
  return Object.keys(reviewDraft(week)).length ? 'Draft saved' : ''
}

export function clearSavedDraft(week: string, saved: Record<string, unknown>) {
  const current = reviewDraft(week)
  for (const field of reviewFields) {
    if (current[field] !== saved[field]) continue
    const key = fieldKey(week, field)
    localStorage.removeItem(key)
    temporary.delete(key)
  }
}
