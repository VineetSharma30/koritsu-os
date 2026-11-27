export const today = () => dateKey(new Date())
export function dateKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}
export function shift(day: string, n: number) {
  const date = new Date(day + 'T12:00:00')
  date.setDate(date.getDate() + n)
  return dateKey(date)
}
const formats = new Map<string, Intl.DateTimeFormat>()
export function fmt(day: string, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options)
  let format = formats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', options)
    formats.set(key, format)
  }
  const date = new Date(day + 'T12:00:00')
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : format.format(date)
}
export function weekStart(day: string) {
  return shift(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7))
}
export function recentDays() {
  const day = today()
  return Array.from({ length: 7 }, (_, i) => shift(day, i - 6))
}
export function dueLabel(day: string) {
  if (!day) return 'No date'
  if (day === today()) return 'Today'
  if (day === shift(today(), 1)) return 'Tomorrow'
  if (day === shift(today(), -1)) return 'Yesterday'
  return fmt(day, { month: 'short', day: 'numeric' })
}
