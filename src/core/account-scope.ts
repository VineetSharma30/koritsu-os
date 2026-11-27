export const hosted = Boolean(
  import.meta.env?.VITE_SUPABASE_URL && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY,
)

// One document keeps one identity for its entire lifetime, including pending writes.
let owner = ''
export function setStorageOwner(id: string) {
  if (owner && owner !== id) throw Error('Reload Koritsu to change accounts.')
  owner = id
}
export function accountKey(key: string) {
  return hosted ? 'koritsu.user.' + (owner || 'signed-out') + '.' + key : key
}
