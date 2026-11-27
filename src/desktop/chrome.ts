import type { Workspace } from '../core/types.ts'
import { apps, themes } from '../core/catalog.ts'
import { esc } from '../ui/html.ts'
import { effectiveTheme } from '../features/appearance/picker.ts'
import { icon, mark } from '../ui/icons.ts'
import { button } from '../ui/button.ts'

export function topbar(data: Workspace) {
  const theme = themes.find((t) => t.id === effectiveTheme(data.theme)) || themes[0]
  return `<header class="os-bar"><div class="bar-left"><a href="/today" class="wordmark" aria-label="Koritsu OS overview">${mark}<span>koritsu<span class="os-word">OS</span></span></a><i class="sep"></i><button class="workspace-menu" aria-label="Workspace" aria-haspopup="dialog" data-action="launcher">${icon('overview', 14)}<span>Workspace</span>${icon('chevron', 12)}</button></div>
  <div class="bar-center"><span class="status-dot"></span>Personal workspace</div>
  <div class="bar-right"><button class="theme-button" data-action="themes" aria-label="Appearance · ${esc(theme.name)}" title="${esc(theme.name)}"><span class="theme-dot"></span><span>${theme.name}</span>${icon('chevron', 12)}</button><i class="sep"></i><span class="network-state" title="Network status">${icon('wifi', 15)}</span><time id="clock"></time>
  ${button('quick-capture', '', 'plus', 'icon-button', 'aria-label="Quick capture" title="Quick capture"')}
  <a href="/settings" class="icon-button topbar-settings" data-app="settings" aria-label="Settings" title="Settings">${icon('settings', 16)}</a>
  ${button('lock', '', 'lock', 'icon-button', 'aria-label="Lock desktop" title="Lock desktop"')}</div></header>`
}
export function dock(route: string) {
  return `<nav aria-label="Application taskbar" class="dock">${apps
    .filter((a) => a.id !== 'settings')
    .map(
      (a) =>
        `${a.id === 'day-plan' || a.id === 'terminal' ? '<span class="dock-sep"></span>' : ''}<a href="/${a.id}" data-app="${a.id}" class="dock-app ${route === a.id ? 'active' : ''}" ${route === a.id ? 'aria-current="page"' : ''} title="${a.label}">${icon(a.icon, 21)}<span>${a.label}</span></a>`,
    )
    .join('')}</nav>`
}
export function launcher() {
  return `<div class="launcher-grid">${apps.map((a) => `<a href="/${a.id}"><span>${icon(a.icon, 22)}</span>${a.label}${icon('upRight', 13)}</a>`).join('')}</div>`
}
