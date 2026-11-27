import '../styles/workspace.css'
import { fmt, today } from '../core/dates.ts'
import { apps, appById, collections } from '../core/catalog.ts'
import { load, save, updateWorkspace, DB_KEY } from '../core/workspace.ts'
import { esc } from '../ui/html.ts'
import { searchRecords, setHabitLevel, uid } from '../core/records.ts'
import { topbar, dock, launcher } from './chrome.ts'
import { icon } from '../ui/icons.ts'
import {
  windowApp,
  windowLabel,
  windowUrl,
  windowFromLocation,
  terminalNumber,
} from './sessions.ts'
import { createWidgetLayout } from './widgets/layout.ts'
import { widgetBoard, widgetSettings, widgetsKey } from './widgets/board.ts'
import { createManager, WINDOW_LIMIT } from './windows/manager.ts'
type Backup = ReturnType<typeof import('../core/backup.ts').exportWorkspace>
import { matchShortcut } from './shortcuts.ts'
import { createWorkspaceMenu } from './menu.ts'
import { capture } from '../core/planning.ts'
import { endSession } from '../features/account/session.ts'
import { showLogin } from '../features/account/login.ts'
import {
  appearancePicker,
  getWallpaper,
  selectWallpaper,
  wallpaperKey,
  motionKey,
  motionPreference,
  setMotion,
  effectiveTheme,
  matchKey,
  matchesWallpaper,
  setMatching,
} from '../features/appearance/picker.ts'

const shell = document.querySelector<HTMLElement>('#shell'),
  overlay = document.querySelector<HTMLElement>('#overlay')
let data = load(),
  lastWall = '',
  wallVersion = 0,
  opener
let backupPreview: Backup | null = null,
  optionsFor = ''
const pendingRecord = new Map()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
document.body.classList.add('desktop-session')
shell.innerHTML = `<div id="shell-bar"></div><div class="desktop-paper" aria-hidden="true"><div></div><div></div></div><main class="wm-stage" aria-label="Desktop workspace"><div class="desktop-surface"><div class="widget-canvas"><section class="desktop-widget" data-widget="clock" aria-label="Clock widget"><div class="widget-content clock-content"><time class="desktop-clock"></time><div class="desktop-date"></div><div class="desktop-actions"><button class="desktop-open" data-action="launcher">${icon('overview', 14)} Applications</button><button class="desktop-open" data-action="widgets">${icon('edit', 14)} Widgets</button></div></div></section><aside class="desk-widgets" aria-label="Desktop widgets"></aside></div></div><div class="arrange-tools" hidden><span>Drag to move · Drag edges to resize</span><button data-action="reset-widgets" class="button outline tiny">Reset layout</button><button data-action="finish-widgets" class="button primary tiny">Done</button></div></main><div id="shell-dock"></div>`
const bar = shell.querySelector('#shell-bar'),
  dockHost = shell.querySelector('#shell-dock'),
  stage = shell.querySelector<HTMLElement>('.wm-stage')
const manager = createManager(stage, update, shellNotice)
const board = stage.querySelector('.desk-widgets')
const widgetLayout = createWidgetLayout(
  stage.querySelector<HTMLElement>('.desktop-surface'),
  shellNotice,
)
let boardDay = ''
function refreshWidgets() {
  widgetLayout.cancelDrag()
  board.innerHTML = widgetBoard(data)
  widgetLayout.refresh()
  boardDay = today()
}
function routeId() {
  return windowFromLocation(location)
}
function terminals() {
  return [...manager.records.keys()]
    .filter(terminalNumber)
    .sort((a, b) => terminalNumber(a) - terminalNumber(b))
}
function groupWindowId(id) {
  if (id !== 'terminal') return id
  return terminalNumber(manager.active) ? manager.active : terminals()[0] || 'terminal'
}
function newTerminal() {
  const n = Math.max(0, ...terminals().map(terminalNumber)) + 1
  const id = n === 1 ? 'terminal' : 'terminal-' + n
  dismiss()
  if (manager.page) manager.openPage(id)
  else manager.open(id)
}
function workspaceAction(id) {
  switch (id) {
    case 'lock':
      dismiss()
      endSession()
      document.querySelector<HTMLVideoElement>('.desktop-paper video')?.pause()
      showLogin()
      return
    case 'launcher':
      if (overlay.firstChild) dismiss()
      else modal('launcher')
      return
    case 'settings':
      if (manager.page) manager.openPage('settings')
      else manager.open('settings')
      return
    case 'themes':
    case 'widgets':
    case 'backup':
    case 'quick-capture':
      modal(id)
      return
    case 'arrange-widgets':
      dismiss()
      if (manager.active) manager.showDesktop()
      widgetLayout.arrange(true)
      return
    case 'new-terminal':
      newTerminal()
      return
    case 'show-desktop':
      manager.showDesktop()
      return
    case 'layout':
      if (matchMedia('(max-width:680px)').matches) {
        shellNotice('Narrow screens show one window per desk.')
        return
      }
      manager.toggleTiling()
      return
    case 'page':
      if (manager.page) manager.leavePage('push')
      else if (manager.active) manager.openPage(manager.active)
      return
    case 'minimize':
      if (manager.active) manager.hide(manager.active)
      return
  }
}
const openWorkspaceMenu = createWorkspaceMenu(workspaceAction)
document.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  if (document.body.classList.contains('login-active')) return
  if (!overlay.firstChild) openWorkspaceMenu(e.clientX, e.clientY)
})
function sessionPicker() {
  return (
    '<div class="session-list">' +
    terminals()
      .map((id) => {
        const record = manager.records.get(id)
        return `<button data-session="${id}">${icon('terminal', 16)} <span>${windowLabel(id)}</span><small>${record.minimized ? 'Minimized' : id === manager.active ? 'Active' : 'Open'}</small></button>`
      })
      .join('') +
    '</div><div class="launch-actions"><button class="button primary" data-action="new-terminal">' +
    icon('plus', 14) +
    'New terminal</button></div>'
  )
}
function update(id, records, historyMode) {
  if (id && widgetLayout.editing) widgetLayout.arrange(false)
  if (!manager.page) dockHost.classList.remove('pointer-near')
  const url = windowUrl(id, manager.page ? 'page' : '')
  if (location.pathname + location.search !== url) {
    if (historyMode === 'push') history.pushState(null, '', url)
    if (historyMode === 'replace') history.replaceState(null, '', url)
  }
  document.title = (windowLabel(id) || 'Desktop') + ' · Koritsu OS'
  const layout = bar.querySelector('[data-action="layout"]')
  if (layout) {
    layout.setAttribute('aria-pressed', String(manager.tiled))
    layout.innerHTML =
      icon('overview', 14) + '<span>' + (manager.tiled ? 'Tiled' : 'Floating') + '</span>'
  }
  for (const a of shell.querySelectorAll<HTMLAnchorElement>('a[data-app]')) {
    const appId = a.dataset.app,
      instances = appId === 'terminal' ? terminals() : []
    const r = instances.length
      ? records.get(instances.find((key) => !records.get(key).minimized) || instances[0])
      : records.get(appId)
    a.classList.toggle('active', appId === windowApp(id)?.id && a.classList.contains('dock-app'))
    const existingBadge = a.querySelector('.instance-count')
    if (instances.length > 1) {
      const badge = existingBadge || document.createElement('b')
      badge.className = 'instance-count'
      badge.textContent = String(instances.length)
      if (!existingBadge) a.append(badge)
      a.setAttribute('aria-label', 'Terminal, ' + instances.length + ' sessions')
      a.setAttribute('aria-haspopup', 'dialog')
    } else if (appId === 'terminal') {
      existingBadge?.remove()
      a.removeAttribute('aria-haspopup')
      a.removeAttribute('aria-label')
    }
    a.search = manager.page ? '?view=page' : ''
    if (appId === windowApp(id)?.id) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
    a.classList.toggle('running', !!r)
    a.classList.toggle('minimized', !!r?.minimized)
    a.title =
      instances.length > 1
        ? 'Choose a terminal session'
        : appById(appId).label + (r?.minimized ? ' · minimized' : r ? ' · running' : '')
  }
  const focusLabel = bar.querySelector('.bar-center')
  if (focusLabel)
    focusLabel.innerHTML = `<span class="status-dot"></span>${windowLabel(id) || 'Desktop'}`
  refreshGroup()
  syncPlayback()
}
dockHost.innerHTML = '<div class="dock-tray">' + dock('') + '</div>'
const dockNav = dockHost.querySelector<HTMLElement>('.dock')
function updateDockEdges() {
  dockNav.classList.toggle('more-left', dockNav.scrollLeft > 1)
  dockNav.classList.toggle(
    'more-right',
    dockNav.scrollLeft + dockNav.clientWidth < dockNav.scrollWidth - 1,
  )
}
dockNav.addEventListener('scroll', updateDockEdges, { passive: true })
new ResizeObserver(updateDockEdges).observe(dockNav)
const clockFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
function clock() {
  const now = new Date(),
    text = clockFormat.format(now)
  bar.querySelector('#clock').textContent = text
  shell.querySelector('.desktop-clock').textContent = text
  shell.querySelector('.desktop-date').textContent = fmt(today(), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  if (boardDay !== today()) refreshWidgets()
  const net = bar.querySelector<HTMLElement>('.network-state')
  net.title = navigator.onLine ? 'Network connected' : 'Offline'
  net.classList.toggle('offline', !navigator.onLine)
}
function updateWallpaper() {
  const wall = getWallpaper(),
    version = ++wallVersion
  if (lastWall === wall.id) {
    syncPlayback()
    return
  }
  const img = new Image(),
    url = wall.image
  img.onload = () => {
    if (version !== wallVersion) return
    const layers = [...shell.querySelectorAll<HTMLElement>('.desktop-paper>div')],
      next = layers.find((l) => !l.classList.contains('visible')) || layers[0]
    next.style.backgroundImage = 'url("' + url + '")'
    const paper = next.parentElement
    paper.querySelector('video')?.remove()
    if (wall.video) {
      const clip = document.createElement('video')
      clip.muted = true
      clip.loop = true
      clip.playsInline = true
      clip.preload = 'none'
      clip.poster = url
      clip.dataset.src = wall.video
      clip.addEventListener(
        'error',
        () => {
          clip.hidden = true
          shellNotice('Video unavailable. Showing its still frame.')
        },
        { once: true },
      )
      next.append(clip)
    }
    for (const l of layers) l.classList.toggle('visible', l === next)
    lastWall = wall.id
    syncPlayback()
  }
  img.src = url
}
function syncPlayback() {
  const clip = shell.querySelector<HTMLVideoElement>('.desktop-paper video')
  if (!clip) return
  if (
    document.hidden ||
    document.body.classList.contains('login-active') ||
    manager.page ||
    !motionPreference() ||
    reducedMotion.matches
  ) {
    clip.pause()
    return
  }
  if (!clip.hasAttribute('src')) clip.src = clip.dataset.src
  if (clip.paused) clip.play().catch(() => {})
}
reducedMotion.addEventListener('change', syncPlayback)
document.addEventListener('visibilitychange', syncPlayback)
document.addEventListener('koritsu-unlocked', syncPlayback)
document.addEventListener('pointerdown', syncPlayback)
function paintShell() {
  document.documentElement.dataset.theme = effectiveTheme(data.theme)
  bar.innerHTML = topbar(data)
  const desk = document.createElement('button')
  desk.className = 'show-desktop'
  desk.dataset.action = 'show-desktop'
  desk.title = 'Show desktop'
  desk.setAttribute('aria-label', 'Show desktop')
  desk.innerHTML = icon('window', 15)
  bar.querySelector('.bar-left').append(desk)
  const layout = document.createElement('button')
  layout.className = 'layout-button'
  layout.dataset.action = 'layout'
  layout.setAttribute('aria-label', 'Tile windows')
  layout.title = 'Switch between tiled and floating windows'
  bar.querySelector('.bar-left').append(layout)
  update(manager.active, manager.records, 'none')
  updateWallpaper()
  clock()
}
function dismiss() {
  const dlg = overlay.querySelector('dialog')
  if (!dlg) return
  dlg.close()
  overlay.replaceChildren()
  document.body.classList.remove('dialog-open')
  backupPreview = null
  if (opener?.isConnected) opener.focus({ preventScroll: true })
}
function populateLauncher() {
  const body = overlay.querySelector('.chooser-body')
  body.innerHTML = `<label class="launcher-search">${icon('search', 18)}<input type="search" aria-label="Search apps and records" placeholder="Search apps and records" id="launch-query" autocomplete="off"></label>
  <div id="launcher-default"><p class="launch-count">${manager.records.size} of ${WINDOW_LIMIT} windows open</p>${launcher()}<div class="launch-actions"><button class="button outline" data-action="desk-layouts">Desk layouts</button><button class="button outline" data-action="choose-group">Open multiple apps…</button><button class="button outline" data-action="widgets">Desktop widgets</button><button class="button outline" data-action="backup">Workspace backup</button></div></div><div id="launcher-results" hidden></div>`
  body
    .querySelector('.launch-actions')
    .insertAdjacentHTML(
      'afterbegin',
      '<button class="button primary" data-action="quick-capture">Quick capture</button>',
    )
  body.querySelector('input').focus()
}
function searchLauncher() {
  const input = overlay.querySelector<HTMLInputElement>('#launch-query')
  if (!input) return
  const term = input.value.trim().toLowerCase(),
    target = overlay.querySelector<HTMLElement>('#launcher-results')
  overlay.querySelector<HTMLElement>('#launcher-default').hidden = !!term
  target.hidden = !term
  if (!term) {
    target.replaceChildren()
    return
  }
  const hits: { app: (typeof apps)[number]; id?: string; title: string; kind: string }[] = apps
    .filter((a) => (a.label + ' ' + a.id).toLowerCase().includes(term))
    .map((app) => ({ app, title: app.label, kind: 'Application' }))
  for (const { app, record } of searchRecords(data, term).sort(
    (a, b) =>
      Number(b.record.title.toLowerCase().includes(term)) -
      Number(a.record.title.toLowerCase().includes(term)),
  )) {
    hits.push({ app, id: record.id, title: record.title, kind: app.label })
  }
  for (const [week, fields] of Object.entries(data.review)) {
    if ([week, ...Object.values(fields)].some((value) => value.toLowerCase().includes(term)))
      hits.push({
        app: appById('review'),
        id: week,
        title: 'Week of ' + fmt(week, { month: 'short', day: 'numeric', year: 'numeric' }),
        kind: 'Review',
      })
  }
  target.innerHTML =
    hits
      .map(
        ({ app, id, title, kind }) =>
          `<button type="button" data-result="${app.id}" ${id ? 'data-id="' + esc(id) + '"' : ''}>${icon(app.icon, 17)}<strong>${esc(title)}</strong><small>${kind}</small></button>`,
      )
      .join('') || '<p role="status">No apps or records found.</p>'
}
overlay.addEventListener('input', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.id === 'launch-query') searchLauncher()
})
overlay.addEventListener('keydown', (e) => {
  if (!(e.target instanceof HTMLElement)) return
  if (!e.target.matches('#launch-query,[data-result]')) return
  const buttons = [...overlay.querySelectorAll<HTMLButtonElement>('[data-result]')],
    index = buttons.findIndex((button) => button === e.target)
  if (e.key === 'Enter' && index === -1 && buttons.length) {
    e.preventDefault()
    buttons[0].click()
  }
  if (e.key === 'ArrowDown' && buttons.length) {
    e.preventDefault()
    buttons[Math.min(index + 1, buttons.length - 1)].focus()
  }
  if (e.key === 'ArrowUp' && index >= 0) {
    e.preventDefault()
    ;(buttons[index - 1] || overlay.querySelector<HTMLInputElement>('#launch-query')).focus()
  }
})
function deliverRecord(window) {
  const record = pendingRecord.get(window.id)
  if (!window.ready || !record) return
  pendingRecord.delete(window.id)
  window.el
    .querySelector('iframe')
    .contentWindow.postMessage({ type: 'koritsu-record', id: record }, location.origin)
}
function openRecord(appId, recordId) {
  const id = groupWindowId(appId)
  if (!(manager.page ? manager.openPage(id) : manager.open(id))) return false
  if (recordId) {
    pendingRecord.set(id, recordId)
    deliverRecord(manager.records.get(id))
  }
  return true
}
function deskLayoutList() {
  const list = overlay.querySelector('.saved-desks')
  if (!list) return
  list.innerHTML =
    (data.deskLayouts || [])
      .map(
        (d) =>
          `<div class="saved-desk"><button data-restore-desk="${esc(d.id)}"><strong>${esc(d.name)}</strong><small>${d.windows.map((w) => esc(windowLabel(w.id))).join(' · ')}</small></button><button class="icon-button" data-remove-desk="${esc(d.id)}" aria-label="Remove ${esc(d.name)}">${icon('trash', 16)}</button></div>`,
      )
      .join('') || '<p>No saved desks yet.</p>'
}
function deskLayouts() {
  const current = manager.captureDesk(),
    body = overlay.querySelector('.chooser-body')
  overlay.querySelector('#chooser-title').textContent = 'Desk layouts'
  body.innerHTML = `<div class="desk-layouts"><form id="save-desk"><label class="form-field">Desk name<input name="deskName" required maxlength="60" autocomplete="off" placeholder="e.g. Writing desk"></label><button class="button primary" ${current.windows.length ? '' : 'disabled'}>Save current desk</button></form>
    <p class="desk-current">${current.windows.length ? 'Current desk · ' + current.windows.map((w) => esc(windowLabel(w.id))).join(', ') : 'Open an app to save a desk.'}</p><div class="saved-desks"></div><p class="desk-feedback" role="status"></p><button class="button outline" data-action="single-launch">Back to applications</button></div>`
  deskLayoutList()
  body.querySelector('input').focus()
}
async function editLayouts(change) {
  const feedback = overlay.querySelector('.desk-feedback')
  try {
    const result = await updateWorkspace(data.restoreId, (w) => {
      w.deskLayouts ??= []
      return change(w.deskLayouts)
    })
    data = result.workspace
    deskLayoutList()
    feedback.textContent = result.issue || 'Desk layouts updated.'
    return !result.issue
  } catch (err) {
    feedback.textContent = err.message
    return false
  }
}
overlay.addEventListener('submit', async (e) => {
  if (!(e.target instanceof HTMLFormElement)) return
  if (e.target.id !== 'save-desk') return
  e.preventDefault()
  const field = e.target.querySelector<HTMLInputElement>('[name=deskName]'),
    name = field.value.trim(),
    current = manager.captureDesk()
  if (!name || !current.windows.length) {
    overlay.querySelector('.desk-feedback').textContent = name
      ? 'Open an app to save a desk.'
      : 'Enter a desk name.'
    return
  }
  if (
    await editLayouts((list) => {
      if (list.some((d) => d.name.toLowerCase() === name.toLowerCase()))
        return 'A desk already has this name. Choose another name.'
      list.push({ id: uid(), name, ...current })
    })
  )
    field.value = ''
})
const backupBody =
  () => `<div class="backup-panel"><p>Save your records, review drafts, wallpaper, widgets and window layout in one file.</p>
  <button class="button primary" data-action="export-workspace">${icon('disk', 16)}Export workspace</button>
  <hr><label class="form-field">Import workspace<input type="file" accept=".json,application/json" id="backup-file"></label>
  <div id="backup-preview" role="status"></div></div>`
overlay.addEventListener('change', async (e) => {
  if (!(e.target instanceof HTMLInputElement)) return
  if (e.target.id !== 'backup-file') return
  const input = e.target,
    file = input.files[0],
    preview = overlay.querySelector('#backup-preview')
  backupPreview = null
  preview.replaceChildren()
  if (!file) return
  try {
    const { validateBackup } = await import('../core/backup.ts')
    const parsed = validateBackup(JSON.parse(await file.text()))
    if (!input.isConnected || input.files[0] !== file) return
    backupPreview = parsed
    const count = collections.reduce((n, a) => n + parsed.workspace[a.id].length, 0),
      weeks = Object.keys(parsed.workspace.review).length
    preview.innerHTML = `<p><strong>${count} records · ${weeks} saved reviews</strong></p><p>Restoring replaces your current records, drafts and desktop settings with this backup.</p><button class="button primary" data-action="restore-workspace">Restore workspace</button>`
  } catch {
    if (input.files[0] === file)
      preview.textContent = 'This file is not a valid Koritsu workspace backup.'
  }
})
function chooseGroup() {
  const body = overlay.querySelector('.chooser-body')
  body.innerHTML =
    '<p class="launch-count" role="status"></p><div class="launcher-grid group-choice">' +
    apps
      .map(
        (a) =>
          `<label><input type="checkbox" name="launch-app" value="${a.id}">${icon(a.icon, 17)}${a.label}</label>`,
      )
      .join('') +
    '</div><div class="launch-actions"><button class="button outline" data-action="single-launch">Back</button><button class="button primary" data-action="launch-group" disabled>Open together</button></div>'
  refreshGroup()
  body.querySelector<HTMLInputElement>('input:enabled')?.focus()
}
function refreshGroup() {
  const inputs = [...overlay.querySelectorAll<HTMLInputElement>('[name="launch-app"]')]
  if (!inputs.length) return
  const selected = inputs.filter((input) => input.checked)
  const total =
    manager.records.size +
    selected.filter((input) => !manager.records.has(groupWindowId(input.value))).length
  for (const input of inputs)
    input.disabled =
      !input.checked && total >= WINDOW_LIMIT && !manager.records.has(groupWindowId(input.value))
  const remaining = WINDOW_LIMIT - total
  overlay.querySelector('.launch-count').textContent =
    remaining > 0
      ? `${remaining} window slot${remaining === 1 ? '' : 's'} available`
      : manager.records.size === WINDOW_LIMIT
        ? `${WINDOW_LIMIT} windows open · Close one to free a slot.`
        : `All ${WINDOW_LIMIT} slots selected · Uncheck an app to choose another.`
  overlay.querySelector<HTMLButtonElement>('[data-action="launch-group"]').disabled =
    !selected.length || total > WINDOW_LIMIT
}
overlay.addEventListener('change', (e) => {
  if (!(e.target instanceof HTMLInputElement)) return
  if (e.target.matches('[data-widget-option]')) {
    try {
      const ids = [
        ...overlay.querySelectorAll<HTMLInputElement>('[data-widget-option]:checked'),
      ].map((input) => input.dataset.widgetOption)
      localStorage.setItem(widgetsKey, JSON.stringify(ids))
      refreshWidgets()
    } catch {
      shellNotice('Widget preferences could not be saved.')
      e.target.checked = !e.target.checked
    }
  }
  if (e.target.name === 'launch-app') refreshGroup()
})
function modal(kind) {
  const isThemes = kind === 'themes',
    existing = overlay.querySelector('dialog')
  const title = {
    themes: 'Appearance',
    widgets: 'Desktop widgets',
    sessions: 'Terminal sessions',
    launcher: 'Applications',
    backup: 'Workspace backup',
    'quick-capture': 'Quick capture',
    'window-options': windowLabel(optionsFor) + ' options',
  }[kind]
  const body = isThemes
    ? appearancePicker(data.theme)
    : kind === 'widgets'
      ? widgetSettings()
      : kind === 'sessions'
        ? sessionPicker()
        : kind === 'backup'
          ? backupBody()
          : kind === 'window-options'
            ? `<div class="window-menu"><a class="button outline" href="${windowUrl(optionsFor, 'page')}" target="_blank" rel="noopener">${icon('upRight', 16)}Open in new tab</a></div>`
            : launcher()
  if (existing) dismiss()
  opener = document.activeElement
  overlay.innerHTML = `<dialog class="modal ${isThemes ? 'appearance-modal' : 'launcher'}" aria-labelledby="chooser-title"><div class="dialog-head"><span class="panel-icon">${icon(isThemes ? 'palette' : 'overview', 18)}</span><h2 id="chooser-title">${title}</h2><button class="icon-button" data-action="dismiss" aria-label="Close dialog">${icon('x', 17)}</button></div><div class="chooser-body">${body}</div></dialog>`
  const dlg = overlay.querySelector('dialog')
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss()
  })
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) {
      const b = dlg.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
        dismiss()
    }
  })
  document.body.classList.add('dialog-open')
  dlg.showModal()
  if (kind === 'launcher') populateLauncher()
  if (kind === 'quick-capture') {
    const generation = data.restoreId
    dlg.querySelector('.chooser-body').innerHTML =
      `<form class="planning-form" id="quick-capture-form"><fieldset class="capture-types"><legend>Save as</legend><label><input type="radio" name="kind" value="tasks" checked> Task</label><label><input type="radio" name="kind" value="notes"> Note</label></fieldset><label class="form-field">Quick entry<textarea required name="text" rows="3" placeholder="What’s on your mind?"></textarea></label><p class="form-error" role="alert"></p><div class="capture-actions"><small>Enter to save · Shift + Enter for a new line</small><button type="submit" class="button primary">Capture</button></div></form>`
    const form = dlg.querySelector('form'),
      entry = form.querySelector<HTMLTextAreaElement>('[name=text]')
    entry.focus()
    entry.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        form.requestSubmit()
      }
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (form.dataset.writing) return
      form.dataset.writing = 'true'
      const kind = form.querySelector<HTMLInputElement>('[name=kind]:checked').value,
        text = entry.value
      try {
        const result = await updateWorkspace(generation, (w) => {
          capture(w, kind, text)
        })
        data = result.workspace
        refreshWidgets()
        if (form.isConnected) dismiss()
        shellNotice(kind === 'tasks' ? 'Task captured.' : 'Note captured.')
      } catch (err) {
        form.querySelector('.form-error').textContent = err.message
      } finally {
        delete form.dataset.writing
      }
    }
  }
}
function appearanceRefresh(selector) {
  const body = overlay.querySelector('.chooser-body')
  if (body) {
    body.innerHTML = appearancePicker(data.theme)
    body.querySelector(selector)?.focus({ preventScroll: true })
  }
  paintShell()
  for (const r of manager.records.values())
    r.el
      .querySelector('iframe')
      .contentWindow.postMessage({ type: 'koritsu-appearance' }, location.origin)
}
document.addEventListener('click', async (e) => {
  const el = (e.target as Element).closest<HTMLButtonElement | HTMLAnchorElement>('button,a')
  if (el?.dataset.action === 'window-options') {
    optionsFor = el.closest<HTMLElement>('[data-window]').dataset.window
    modal('window-options')
    return
  }
  if (!el || e.defaultPrevented || el.closest('.wm-tools')) return
  if (el.dataset.restoreDesk) {
    const layout = (load().deskLayouts || []).find((d) => d.id === el.dataset.restoreDesk)
    const error = layout ? manager.restoreDesk(layout) : 'This saved desk was removed.'
    if (error) overlay.querySelector('.desk-feedback').textContent = error
    else {
      dismiss()
      shellNotice('Restored ' + layout.name + '.')
    }
    return
  }
  if (el.dataset.removeDesk) {
    await editLayouts((list) => {
      const i = list.findIndex((d) => d.id === el.dataset.removeDesk)
      if (i >= 0) list.splice(i, 1)
    })
    return
  }
  if (el.dataset.openTask) {
    openRecord('tasks', el.dataset.openTask)
    return
  }
  if (el.dataset.result) {
    if (!openRecord(el.dataset.result, el.dataset.id)) {
      const results = overlay.querySelector<HTMLElement>('#launcher-results')
      results.querySelector('p')?.remove()
      const note = document.createElement('p')
      note.setAttribute('role', 'status')
      note.textContent = 'All nine windows are open. Close one to open this result.'
      results.prepend(note)
      return
    }
    dismiss()
    return
  }
  if (el.dataset.session) {
    const id = el.dataset.session
    dismiss()
    if (manager.page) manager.openPage(id)
    else manager.open(id)
    return
  }
  if (el instanceof HTMLButtonElement && el.dataset.widgetCheck) {
    const kind = el.dataset.widgetCheck,
      id = el.dataset.id,
      day = today(),
      generation = data.restoreId
    el.disabled = true
    try {
      const result = await updateWorkspace(generation, (w) => {
        const item = w[kind].find((row) => row.id === id)
        if (!item) return 'This item was removed.'
        if (kind === 'habits') {
          setHabitLevel(
            item,
            day,
            el.getAttribute('aria-pressed') === 'true' ? '' : el.dataset.level,
          )
          return
        }
        if (item.done) return 'Task already completed.'
        item.done = true
        item.completed = day
      })
      data = result.workspace
      refreshWidgets()
      if (result.issue || kind === 'habits') shellNotice(result.issue || 'Habit updated.')
      else
        shellNotice('Task completed.', async () => {
          try {
            const undone = await updateWorkspace(generation, (w) => {
              const task = w.tasks.find((t) => t.id === id)
              if (!task || !task.done || task.completed !== day) return 'This task changed again.'
              task.done = false
              task.completed = ''
            })
            data = undone.workspace
            refreshWidgets()
            shellNotice(undone.issue || 'Task reopened.')
          } catch (err) {
            shellNotice(err.message)
          }
        })
    } catch (err) {
      el.disabled = false
      shellNotice(err.message)
    }
    return
  }
  if (el.hasAttribute('data-match')) {
    try {
      setMatching(!matchesWallpaper())
      appearanceRefresh('[data-match]')
    } catch {
      shellNotice('Palette preference could not be saved.')
    }
    return
  }
  if (el.hasAttribute('data-motion')) {
    try {
      setMotion(!motionPreference())
      appearanceRefresh('[data-motion]')
    } catch {
      shellNotice('Motion preference could not be saved.')
    }
    return
  }
  if (el.dataset.wall) {
    try {
      selectWallpaper(el.dataset.wall)
      appearanceRefresh('[data-wall="' + el.dataset.wall + '"]')
    } catch {
      shellNotice('Wallpaper could not be saved by this browser.')
    }
    return
  }
  if (el.dataset.palette) {
    const d = load()
    d.theme = el.dataset.palette
    try {
      setMatching(false)
      data = await save(d)
      appearanceRefresh('[data-palette="' + el.dataset.palette + '"]')
    } catch {
      shellNotice('Palette could not be saved by this browser.')
    }
    return
  }
  switch (el.dataset.action) {
    case 'backup':
    case 'launcher':
    case 'widgets':
    case 'arrange-widgets':
    case 'new-terminal':
    case 'themes':
    case 'show-desktop':
    case 'layout':
    case 'lock':
    case 'quick-capture':
      workspaceAction(el.dataset.action)
      return
    case 'export-workspace': {
      try {
        const { exportWorkspace } = await import('../core/backup.ts')
        const contents = JSON.stringify(exportWorkspace(manager.active, manager.page), null, 2)
        const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'koritsu-workspace-' + today() + '.json'
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch {
        shellNotice('Could not export this workspace.')
      }
      return
    }
    case 'restore-workspace': {
      if (!(el instanceof HTMLButtonElement) || !backupPreview || el.disabled) return
      const backup = backupPreview
      el.disabled = true
      try {
        const { restoreWorkspace } = await import('../core/backup.ts')
        await restoreWorkspace(backup)
        history.replaceState(
          null,
          '',
          windowUrl(backup.desktop.active, backup.desktop.page ? 'page' : ''),
        )
        location.reload()
      } catch {
        el.disabled = false
        overlay.querySelector('#backup-preview p').textContent =
          'Restore failed. Check available browser storage and try again.'
      }
      return
    }
    case 'choose-group':
      chooseGroup()
      return
    case 'desk-layouts':
      deskLayouts()
      return
    case 'single-launch':
      overlay.querySelector('#chooser-title').textContent = 'Applications'
      populateLauncher()
      return
    case 'launch-group': {
      const ids = [
        ...overlay.querySelectorAll<HTMLInputElement>('[name="launch-app"]:checked'),
      ].map((input) => groupWindowId(input.value))
      if (manager.openTogether(ids)) dismiss()
      return
    }
    case 'finish-widgets':
      widgetLayout.arrange(false)
      return
    case 'reset-widgets':
      widgetLayout.reset()
      return
    case 'dismiss':
      dismiss()
      return
  }
  if (
    el instanceof HTMLAnchorElement &&
    el.target !== '_blank' &&
    el.origin === location.origin &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey &&
    !e.altKey
  ) {
    let id = el.pathname.slice(1)
    if (appById(id)) {
      e.preventDefault()
      dismiss()
      if (id === 'terminal') {
        const ids = terminals()
        if (ids.length > 1) {
          modal('sessions')
          return
        }
        id = ids[0] || id
      }
      if (manager.page) {
        manager.openPage(id)
        return
      }
      if (el.dataset.app && id === manager.active) {
        manager.hide(id)
        return
      }
      manager.open(id)
    }
  }
})
let noticeTimer
function shellNotice(msg: string, undo?: () => void) {
  const n = document.querySelector('#toast')
  n.textContent = msg
  if (undo) {
    const button = document.createElement('button')
    button.className = 'toast-undo'
    button.textContent = 'Undo'
    button.type = 'button'
    button.addEventListener(
      'click',
      () => {
        button.disabled = true
        undo()
      },
      { once: true },
    )
    n.append(button)
  }
  n.classList.add('visible')
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(
    () => {
      n.classList.remove('visible')
      n.replaceChildren()
    },
    undo ? 10000 : 3200,
  )
}
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin) return
  const r = [...manager.records.values()].find(
    (r) => r.el.querySelector('iframe').contentWindow === e.source,
  )
  if (!r) return
  const msg = e.data
  if (msg?.type === 'koritsu-app-ready') {
    r.ready = true
    deliverRecord(r)
    r.el
      .querySelector('iframe')
      .contentWindow.postMessage(
        { type: 'koritsu-page-mode', page: manager.page === r.id },
        location.origin,
      )
  }
  if (document.body.classList.contains('login-active')) return
  if (r.el.hidden || r.leaving) return
  if (msg?.type === 'koritsu-open-record' && msg.app === 'tasks' && typeof msg.id === 'string') {
    openRecord('tasks', msg.id)
    return
  }
  if (
    msg?.type === 'koritsu-context' &&
    !overlay.firstChild &&
    Number.isFinite(msg.x) &&
    Number.isFinite(msg.y)
  ) {
    const rect = r.el.querySelector('iframe').getBoundingClientRect()
    manager.focus(r.id)
    openWorkspaceMenu(rect.left + msg.x, rect.top + msg.y)
    return
  }
  if (msg?.type === 'koritsu-workspace-action' && (!overlay.firstChild || msg.action === 'lock')) {
    manager.focus(r.id)
    workspaceAction(msg.action)
    return
  }
  if (msg?.type === 'koritsu-dock-proximity' && manager.page === r.id)
    dockHost.classList.toggle('pointer-near', msg.near === true)
  if (msg?.type === 'koritsu-focus') manager.focus(r.id)
  if (msg?.type === 'koritsu-open' && appById(msg.id)) {
    const ids = msg.id === 'terminal' ? terminals() : []
    if (ids.length > 1) {
      modal('sessions')
      return
    }
    const id = ids[0] || msg.id
    if (manager.page) manager.openPage(id)
    else manager.open(id)
  }
  if (msg?.type === 'koritsu-launcher') modal('launcher')
  if (msg?.type === 'koritsu-return-desktop' && r.id === manager.page) manager.leavePage('push')
})
function applyLocation() {
  const id = routeId()
  if (!id) {
    manager.showDesktop('none')
    return
  }
  const page = new URLSearchParams(location.search).get('view') === 'page'
  const opened = page ? manager.openPage(id, 'none') : manager.open(id, 'none')
  if (!opened) {
    history.replaceState(null, '', windowUrl(manager.active, manager.page ? 'page' : ''))
  } else if (!page) {
    manager.leavePage()
  }
}
window.addEventListener('popstate', () => {
  dismiss()
  applyLocation()
})
window.addEventListener('storage', (e) => {
  if (e.key === widgetsKey) {
    refreshWidgets()
    if (overlay.querySelector('.widget-options'))
      overlay.querySelector('.chooser-body').innerHTML = widgetSettings()
  }
  if (e.key === DB_KEY) {
    data = load()
    refreshWidgets()
    searchLauncher()
    deskLayoutList()
    if (document.documentElement.dataset.theme !== effectiveTheme(data.theme)) paintShell()
  }
  if (e.key === wallpaperKey || e.key === matchKey) paintShell()
  if (e.key === motionKey) syncPlayback()
})
document.addEventListener('keydown', (e) => {
  if (document.body.classList.contains('login-active')) return
  if (document.querySelector('.workspace-context[open]')) return
  if (e.key === 'Escape' && manager.page && !overlay.firstChild) manager.leavePage('push')
  const action = matchShortcut(e)
  if (!action || (overlay.firstChild && action !== 'launcher' && action !== 'lock')) return
  e.preventDefault()
  if (e.repeat) return
  if (action === 'workspace-menu') {
    const box = (e.target as Element).getBoundingClientRect()
    openWorkspaceMenu(box.left + 12, box.top + 12)
  } else workspaceAction(action)
})
window.addEventListener('online', clock)
window.addEventListener('offline', clock)
paintShell()
manager.restore(routeId())
applyLocation()
setInterval(clock, 10000)
