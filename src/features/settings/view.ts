import { esc } from '../../ui/html.ts'
import { icon } from '../../ui/icons.ts'
import { commandGroups, commandFlags } from '../terminal/commands.ts'
import { shortcuts } from '../../desktop/shortcuts.ts'
import { profileSettings } from '../account/login.ts'

import { privacyView } from './privacy.ts'
export { bindPrivacy } from './privacy.ts'

const pages = {
  workspace: 'Workspace',
  profile: 'Profile & login',
  privacy: 'Privacy & data',
  keys: 'Key map',
  commands: 'Command reference',
}
const controls = [
  ['themes', 'palette', 'Appearance', 'Wallpapers, motion and color palettes'],
  ['widgets', 'overview', 'Desktop widgets', 'Choose the widgets on your desktop'],
  ['arrange-widgets', 'edit', 'Arrange widgets', 'Move and resize your desktop widgets'],
  ['backup', 'disk', 'Workspace backup', 'Export or restore your workspace'],
]
const keycaps = (keys) => keys.map((key) => '<kbd>' + esc(key) + '</kbd>').join('')
const localKeys = [
  ['Windows', ['Esc'], 'Restore a full-page app'],
  ['Windows', ['Arrows'], 'Move a focused floating title bar'],
  ['Windows', ['Shift', 'Arrows'], 'Resize a focused floating window'],
  ['Widget editing', ['Arrows'], 'Move the focused widget'],
  ['Widget editing', ['Shift', 'Arrows'], 'Resize the focused widget'],
  ['Widget editing', ['Alt', 'Arrows'], 'Move in one-pixel steps'],
  ['Widget editing', ['Esc'], 'Finish arranging widgets'],
  ['Terminal', ['↑ / ↓'], 'Recall commands from this session'],
  ['Terminal', ['Tab / →'], 'Accept the inline suggestion at the end of the prompt'],
  ['Terminal', ['Alt', '↑ / ↓'], 'Choose the previous or next suggested flag or value'],
  ['Terminal', ['Ctrl', 'L'], 'Clear output and keep the current input'],
]
function keyMap() {
  const bindings = [...shortcuts.map((s) => [s.group, s.keys, s.label]), ...localKeys]
  return [...new Set(bindings.map(([group]) => group))]
    .map(
      (group) =>
        `<section class="settings-group"><h2>${group}</h2>${bindings
          .filter(([section]) => section === group)
          .map(
            ([, keys, label]) =>
              `<div class="key-binding"><span>${label}</span><span class="key-caps">${keycaps(keys)}</span></div>`,
          )
          .join('')}</section>`,
    )
    .join('')
}
export function commandReference(query) {
  const term = query.trim().toLowerCase()
  const groups = Object.entries(commandGroups)
    .map(([group, entries]) => {
      const matches = entries.filter(([name, desc, example]) =>
        [group, name, desc, example, commandFlags(name)].join(' ').toLowerCase().includes(term),
      )
      if (!matches.length) return ''
      return `<section class="settings-group"><h2>${group}</h2>${matches
        .map(([name, desc, example]) => {
          const flags = commandFlags(name)
          return `<article class="command-entry"><h3><code>${name}</code></h3><p>${esc(desc)}</p><code class="command-example">${esc(example)}</code>${flags ? `<small>Flags · ${esc(flags)}</small>` : ''}</article>`
        })
        .join('')}</section>`
    })
    .join('')
  return groups || '<p class="settings-empty" role="status">No matching commands.</p>'
}
export function settingsView(section, query, data) {
  const nav = Object.entries(pages)
    .map(
      ([key, name]) =>
        `<button data-action="settings-section" data-section="${key}" aria-pressed="${section === key}">${name}</button>`,
    )
    .join('')
  let body
  if (section === 'profile') body = profileSettings(data)
  else if (section === 'privacy') body = privacyView()
  else if (section === 'keys') body = keyMap()
  else if (section === 'commands')
    body = `<label class="settings-search">${icon('search', 16)}<input type="search" id="command-search" aria-label="Search commands" placeholder="Search commands or flags" value="${esc(query)}"></label><div id="command-reference">${commandReference(query)}</div>`
  else
    body = `<div class="settings-list">${controls.map(([action, ico, title, detail]) => `<button data-action="workspace-control" data-control="${action}"><span class="settings-symbol">${icon(ico, 19)}</span><span><strong>${title}</strong><small>${detail}</small></span>${icon('right', 15)}</button>`).join('')}</div>`
  return `<nav class="settings-nav" aria-label="Settings sections">${nav}</nav><section class="settings-content" aria-label="${pages[section]}">${body}</section>`
}
