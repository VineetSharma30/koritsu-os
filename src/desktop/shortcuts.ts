// These bindings drive both keyboard dispatch and the Settings key map.
export const shortcuts = [
  { id: 'launcher', keys: ['Ctrl / ⌘', 'K'], label: 'Search apps and records', group: 'Workspace' },
  {
    id: 'workspace-menu',
    keys: ['Shift', 'F10'],
    label: 'Open the workspace menu',
    group: 'Workspace',
  },
  { id: 'settings', key: 's', label: 'Open Settings', group: 'Workspace' },
  { id: 'quick-capture', key: 'c', label: 'Quick capture a task or note', group: 'Workspace' },
  { id: 'lock', key: 'k', label: 'Lock the desktop', group: 'Workspace' },
  { id: 'new-terminal', key: 't', label: 'Start a new Terminal session', group: 'Workspace' },
  { id: 'show-desktop', key: 'd', label: 'Show the desktop', group: 'Workspace' },
  { id: 'arrange-widgets', key: 'w', label: 'Move and resize widgets', group: 'Workspace' },
  { id: 'layout', key: 'l', label: 'Switch tiled or floating layout', group: 'Windows' },
  { id: 'page', key: 'f', label: 'Open active app as a page or restore it', group: 'Windows' },
  { id: 'minimize', key: 'm', label: 'Minimize the active window', group: 'Windows' },
].map((item) => ({ ...item, keys: item.keys || ['Alt', 'Shift', item.key.toUpperCase()] }))

export function matchShortcut(e) {
  if (e.defaultPrevented || e.isComposing || e.getModifierState?.('AltGraph')) return ''
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k')
    return 'launcher'
  if (
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')
  )
    return 'workspace-menu'
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return ''
  return shortcuts.find((item) => item.key && e.code === 'Key' + item.key.toUpperCase())?.id || ''
}
