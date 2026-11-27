import { icon } from '../ui/icons.ts'

const items = [
  ['quick-capture', 'plus', 'Quick capture'],
  ['arrange-widgets', 'edit', 'Move & resize widgets'],
  ['widgets', 'overview', 'Choose widgets'],
  ['themes', 'palette', 'Change wallpaper & theme'],
  ['layout', 'window', 'Switch window layout'],
  ['settings', 'settings', 'Settings'],
  ['lock', 'lock', 'Lock desktop'],
]
export function createWorkspaceMenu(run) {
  const menu = document.createElement('dialog')
  menu.className = 'workspace-context'
  menu.setAttribute('aria-label', 'Edit workspace')
  menu.innerHTML =
    '<h2>Workspace</h2>' +
    items
      .map(([id, ico, label]) => `<button data-choice="${id}">${icon(ico, 16)}${label}</button>`)
      .join('')
  document.body.append(menu)
  const buttons = [...menu.querySelectorAll('button')]
  menu.addEventListener('click', (e) => {
    const item = (e.target as Element).closest<HTMLElement>('[data-choice]')
    const rect = menu.getBoundingClientRect()
    if (item) {
      menu.close()
      run(item.dataset.choice)
    } else if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      menu.close()
  })
  menu.addEventListener('keydown', (e) => {
    const pos = buttons.findIndex((button) => button === document.activeElement)
    const next = {
      ArrowDown: (pos + 1) % buttons.length,
      ArrowUp: (pos + buttons.length - 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[e.key]
    if (next !== undefined) {
      e.preventDefault()
      buttons[next].focus()
    }
  })
  return (x, y) => {
    if (!menu.open) menu.showModal()
    const box = menu.getBoundingClientRect()
    menu.style.left = Math.max(5, Math.min(x, innerWidth - box.width - 5)) + 'px'
    menu.style.top = Math.max(5, Math.min(y, innerHeight - box.height - 5)) + 'px'
    buttons[0].focus({ preventScroll: true })
  }
}
