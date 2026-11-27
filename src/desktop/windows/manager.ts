import { accountKey } from '../../core/account-scope.ts'
import type { AppId, Bounds, Desk } from '../../core/types.ts'
export interface ManagedWindow {
  id: string
  el: HTMLElement
  bounds: Bounds
  minimized: boolean
  leaving?: boolean
  ready?: boolean
  anim?: Animation
}
import { windowApp, windowLabel, windowUrl, terminalNumber, transcriptKey } from '../sessions.ts'
import { icon } from '../../ui/icons.ts'

export const layoutKey = accountKey('koritsu.windows.v1')
const clamp = (n, min, max) => Math.min(Math.max(n, min), Math.max(min, max))
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const easing = 'cubic-bezier(.2,.9,.3,1)'
const preferredWidths: Record<AppId, number> = {
  today: 980,
  'day-plan': 780,
  tasks: 850,
  habits: 870,
  goals: 790,
  projects: 960,
  people: 820,
  notes: 880,
  review: 820,
  agent: 1080,
  terminal: 780,
  settings: 800,
}
export const WINDOW_LIMIT = 9
const gap = 10,
  minTileWidth = 440,
  minTileHeight = 335
const limitMessage = `All ${WINDOW_LIMIT} windows are open. Close one to open another.`
export function createManager(
  stage: HTMLElement,
  changed: (id: string, records: Map<string, ManagedWindow>, mode: string) => void,
  notice: (message: string) => void,
) {
  const records = new Map<string, ManagedWindow>(),
    order: string[] = []
  let active = '',
    gesture = null,
    resizeFrame = 0
  let tiled = true,
    pageId = ''
  try {
    tiled = localStorage.getItem(accountKey('koritsu.tile')) !== 'off'
  } catch {}
  const tiles = new Map<string, Bounds>()
  const desks = document.createElement('nav')
  desks.className = 'desk-switcher'
  desks.setAttribute('aria-label', 'Window desks')
  desks.hidden = true
  stage.append(desks)
  let groups = [],
    shownDesk = 0,
    deskMarkup = ''
  const find = (id) => records.get(id)
  const mobile = () => stage.clientWidth <= 680
  const store = () => {
    try {
      sessionStorage.setItem(
        layoutKey,
        JSON.stringify(
          order.map((id) => {
            const { bounds, minimized } = find(id)
            return { id, bounds, minimized, slot: [...records.keys()].indexOf(id) }
          }),
        ),
      )
    } catch {}
  }
  function singleBounds(id, width = stage.clientWidth, height = stage.clientHeight) {
    const w = Math.min(preferredWidths[windowApp(id).id], Math.round(width * 0.94))
    const h = Math.min(id === 'today' || id === 'agent' ? 760 : 660, Math.round(height * 0.96))
    return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), w, h }
  }
  function restoredBounds(id: string, b: Bounds): Bounds {
    return b && [b.x, b.y, b.w, b.h].every(Number.isFinite) ? b : singleBounds(id)
  }
  function initial(id) {
    const b = singleBounds(id),
      offset = (order.length % 4) * 22
    return bounded({ ...b, x: b.x + offset, y: b.y + offset })
  }
  function bounded(b: Bounds) {
    const w = clamp(b.w, Math.min(370, stage.clientWidth), stage.clientWidth)
    const h = clamp(b.h, Math.min(205, stage.clientHeight), stage.clientHeight)
    return {
      x: clamp(b.x, 0, stage.clientWidth - w),
      y: clamp(b.y, 0, stage.clientHeight - h),
      w,
      h,
    }
  }
  function arrange() {
    tiles.clear()
    const width = stage.clientWidth,
      height = stage.clientHeight
    const ids = [...records.values()].filter((r) => !r.minimized).map((r) => r.id)
    const auto = tiled || mobile()
    const columns = mobile()
      ? 1
      : Math.max(1, Math.min(3, Math.floor((width + gap) / (minTileWidth + gap))))
    const rowsAt = (h) =>
      mobile() ? 1 : Math.max(1, Math.min(2, Math.floor((h + gap) / (minTileHeight + gap))))
    const overflow = auto && !pageId && ids.length > columns * rowsAt(height)
    desks.hidden = !overflow
    const top = overflow ? desks.offsetHeight + 6 : 0,
      room = Math.max(1, height - top)
    const capacity = columns * rowsAt(room)
    groups = []
    if (overflow)
      for (let i = 0; i < ids.length; i += capacity) groups.push(ids.slice(i, i + capacity))
    shownDesk = Math.max(
      0,
      groups.findIndex((group) => group.includes(active)),
    )
    const markup = groups
      .map((group, i) => {
        const names = group.map(windowLabel).join(', ')
        const label = group.length === 1 ? names : 'Desk ' + (i + 1)
        return `<button data-desk="${i}" aria-pressed="${i === shownDesk}" aria-label="Desk ${i + 1}: ${names}" title="${names}"><span>${label}</span>${group.map((id) => icon(windowApp(id).icon, 13)).join('')}</button>`
      })
      .join('')
    if (markup !== deskMarkup) {
      deskMarkup = markup
      desks.innerHTML = markup
      const selected = desks.querySelector<HTMLElement>('[aria-pressed=true]')
      if (selected && desks.scrollWidth > desks.clientWidth)
        desks.scrollLeft = selected.offsetLeft - (desks.clientWidth - selected.offsetWidth) / 2
    }
    if (!auto || pageId || !ids.length) return
    const visible = groups[shownDesk] || ids
    if (visible.length === 1) {
      const id = visible[0],
        b = mobile() ? { x: 0, y: 0, w: width, h: room } : singleBounds(id, width, room)
      tiles.set(id, { ...b, y: top + b.y })
      return
    }
    // Favor a comfortable landscape tile when more than one grid can fit.
    const n = visible.length
    let rows = Math.ceil(n / columns)
    if (rows === 1 && n >= 3 && rowsAt(room) > 1 && width / n < room * 0.85) rows = 2
    let start = 0
    for (let row = 0; row < rows; row++) {
      const count = Math.ceil((n - start) / (rows - row))
      const y = Math.round((row * (room + gap)) / rows),
        bottom = Math.round(((row + 1) * (room + gap)) / rows) - gap
      for (let col = 0; col < count; col++) {
        const x = Math.round((col * (width + gap)) / count),
          right = Math.round(((col + 1) * (width + gap)) / count) - gap
        tiles.set(visible[start++], { x, y: y + top, w: right - x, h: bottom - y })
      }
    }
  }
  desks.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-desk]')
    if (!button) return
    const index = Number(button.dataset.desk),
      group = groups[index]
    if (!group) return
    const id = [...order].reverse().find((key) => group.includes(key))
    focus(id)
    desks.querySelector<HTMLElement>(`[data-desk="${index}"]`)?.focus({ preventScroll: true })
  })
  function draw(r: ManagedWindow) {
    const b = tiles.get(r.id) || bounded(r.bounds)
    Object.assign(r.el.style, {
      left: b.x + 'px',
      top: b.y + 'px',
      width: b.w + 'px',
      height: b.h + 'px',
      zIndex: order.indexOf(r.id) + 1,
    })
    r.el.classList.toggle('focused', r.id === active)
    r.el.classList.toggle('maximized', mobile())
    r.el.hidden =
      r.minimized || (pageId ? r.id !== pageId : (tiled || mobile()) && !tiles.has(r.id))
    r.el.inert = r.el.hidden
    const page = pageId === r.id
    if (r.el.classList.contains('app-page') !== page) {
      r.el.classList.toggle('app-page', page)
      if (terminalNumber(r.id)) {
        const toggle = r.el.querySelector<HTMLAnchorElement>('[data-wm="page"]')
        toggle.title = page ? 'Restore window' : 'Open as page'
        toggle.setAttribute(
          'aria-label',
          page ? 'Restore window' : 'Open ' + windowLabel(r.id) + ' as a page',
        )
        toggle.href = windowUrl(r.id, page ? '' : 'page')
        toggle.innerHTML = icon(page ? 'window' : 'focus', 13)
      }
      notifyPageMode(r)
    }
  }
  function sync(mode) {
    arrange()
    stage.classList.toggle('tiled', tiled)
    for (const r of records.values()) draw(r)
    stage.classList.toggle('has-windows', !!active)
    store()
    changed(active, records, mode)
  }
  function animate(r, frames, duration = 240) {
    r.anim?.cancel()
    if (reduced()) return null
    r.anim = r.el.animate(frames, { duration, easing })
    return r.anim
  }
  function focus(id, mode = 'push') {
    const r = find(id)
    if (!r) return
    if (id === active && !r.minimized && !r.leaving) return
    if (r.leaving) {
      r.leaving = false
      r.anim?.cancel()
    }
    if (pageId && pageId !== id) leavePage()

    const restored = r.minimized
    r.minimized = false
    active = id
    order.splice(order.indexOf(id), 1)
    order.push(id)
    sync(mode)
    if (restored)
      animate(
        r,
        tiled
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: 'translateY(35px) scale(.9)' },
              { opacity: 1, transform: 'none' },
            ],
      )
  }
  function create(id: string, bounds?: Bounds) {
    if (records.size >= WINDOW_LIMIT) {
      notice(limitMessage)
      return null
    }
    const app = windowApp(id),
      label = windowLabel(id)
    const el = document.createElement('section')
    el.className = 'wm-window'
    el.dataset.window = id
    el.setAttribute('aria-label', label + ' window')
    const controls = [
      ['minimize', 'Minimize', 'minus'],
      ['close', 'Close', 'x'],
    ]
    el.innerHTML = `<div class="wm-title" tabindex="0" aria-label="${label} window title bar"><span class="wm-app-mark">${icon(app.icon, 15)}</span><strong>${label}</strong><div class="wm-tools"><a href="${windowUrl(id, 'page')}" target="_blank" rel="noopener" aria-label="Open ${label} in new tab" title="Open in new tab">${icon('upRight', 13)}</a><a href="${windowUrl(id, 'page')}" data-wm="page" aria-label="Open ${label} as a page" title="Open as page">${icon('focus', 13)}</a>${controls.map(([key, action, ico]) => `<button type="button" data-wm="${key}" aria-label="${action} ${label}" title="${action} ${label}">${icon(ico, 13)}</button>`).join('')}</div></div><iframe title="${label} application" src="${windowUrl(id, 'app')}"></iframe><span class="wm-size" data-grip aria-hidden="true"></span>`
    if (app.id === 'terminal') {
      el.classList.add('wm-terminal')
      el.querySelector('.wm-title strong').insertAdjacentHTML(
        'afterend',
        `<button type="button" class="session-plus" data-action="new-terminal" title="New terminal" aria-label="New terminal">${icon('plus', 14)}</button>`,
      )
      el.querySelector('.wm-tools').insertAdjacentHTML(
        'afterbegin',
        `<button type="button" data-wm="clear" title="Clear output" aria-label="Clear terminal">${icon('trash', 13)}</button>`,
      )
    }
    const menu = document.createElement('button')
    menu.type = 'button'
    menu.className = 'window-options'
    menu.dataset.action = 'window-options'
    menu.setAttribute('aria-label', label + ' window options')
    menu.setAttribute('aria-haspopup', 'dialog')
    menu.innerHTML = icon('menu', 17)
    el.querySelector('.wm-tools').prepend(menu)
    const r: ManagedWindow = { id, el, bounds: bounds || initial(app.id), minimized: false }
    el.querySelector('iframe').addEventListener('load', () => notifyPageMode(r))
    records.set(id, r)
    order.push(id)
    stage.append(el)
    return r
  }
  function open(id, mode = 'push') {
    if (!windowApp(id)) return false
    if (records.has(id)) {
      focus(id, mode)
      return true
    }
    const r = create(id)
    if (!r) return false
    focus(id, mode)
    animate(r, [
      { opacity: 0, transform: tiled ? 'scale(.98)' : 'translate(-8px,10px) scale(.96)' },
      { opacity: 1, transform: 'none' },
    ])
    return true
  }
  function openTogether(requested: string[]) {
    const ids = [...new Set(requested)]
    if (!ids.length || !ids.every(windowApp)) return false
    if (records.size + ids.filter((id) => !records.has(id)).length > WINDOW_LIMIT) {
      notice(limitMessage)
      return false
    }
    if (pageId) leavePage()
    if (!tiled) {
      tiled = true
      try {
        localStorage.setItem(accountKey('koritsu.tile'), 'on')
      } catch {}
    }
    for (const id of ids) {
      const r = find(id) || create(id)
      r.leaving = false
      r.anim?.cancel()
      r.minimized = false
      order.splice(order.indexOf(id), 1)
      order.push(id)
    }
    active = ids.at(-1)
    sync('push')
    return true
  }
  function next(mode) {
    active = [...order].reverse().find((id) => !find(id).minimized && !find(id).leaving) || ''
    sync(mode)
  }
  function captureDesk(): Desk {
    const windows = [...records.values()]
      .filter((r) => !r.el.hidden && !r.leaving)
      .map((r) => ({ id: r.id, bounds: { ...r.bounds } }))
    const stack = order.filter((id) => windows.some((w) => w.id === id))
    return {
      windows,
      stack,
      active: stack.includes(active) ? active : stack.at(-1),
      tiled,
      page: !!pageId,
    }
  }
  function restoreDesk(layout: Desk) {
    const missing = layout.windows.filter((w) => !records.has(w.id)).length
    const excess = records.size + missing - WINDOW_LIMIT
    if (excess > 0)
      return `Close ${excess} open window${excess === 1 ? '' : 's'} to restore this desk within the nine-window limit.`
    for (const r of records.values()) {
      r.leaving = false
      r.anim?.cancel()
      r.minimized = true
    }
    for (const { id, bounds } of layout.windows) {
      const box = restoredBounds(id, bounds)
      const r = find(id) || create(id, box)
      records.delete(id)
      records.set(id, r)
      r.bounds = bounded(box)
      r.minimized = false
    }
    for (const id of layout.stack) {
      order.splice(order.indexOf(id), 1)
      order.push(id)
    }
    active = layout.active
    tiled = layout.tiled
    pageId = layout.page ? active : ''
    document.body.classList.toggle('page-session', !!pageId)
    try {
      localStorage.setItem(accountKey('koritsu.tile'), tiled ? 'on' : 'off')
    } catch {}
    sync('push')
  }
  function hide(id, close = false) {
    const r = find(id)
    if (!r || r.leaving) return
    if (pageId === id) leavePage()
    // Park keyboard focus outside the app before making its document inert.
    const dockIcon = document.querySelector<HTMLAnchorElement>(`a[data-app="${windowApp(id).id}"]`)
    if (active === id) dockIcon?.focus({ preventScroll: true })
    r.leaving = true
    const end = () => {
      if (!r.leaving) return
      r.leaving = false
      if (close) {
        r.el.remove()
        records.delete(id)
        order.splice(order.indexOf(id), 1)
        if (terminalNumber(id)) {
          try {
            sessionStorage.removeItem(transcriptKey(id))
          } catch {}
        }
      } else r.minimized = true
      if (active === id) next('replace')
      else sync('replace')
    }
    if (r.el.hidden) {
      end()
      return
    }
    const from = r.el.getBoundingClientRect(),
      dock = dockIcon?.getBoundingClientRect()
    const dx = dock ? dock.left + dock.width / 2 - from.left - from.width / 2 : 0,
      dy = dock ? dock.top - from.top - from.height / 2 : 35
    const exit = tiled
      ? 'scale(.96)'
      : close
        ? 'translateY(8px) scale(.96)'
        : `translate(${dx}px,${dy}px) scale(.14)`
    const anim = animate(
      r,
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: exit },
      ],
      close ? 160 : 210,
    )
    if (anim) anim.onfinish = end
    else end()
  }
  function showDesktop(mode = 'push') {
    if (pageId) leavePage()
    for (const r of records.values()) {
      r.leaving = false
      r.anim?.cancel()
      r.minimized = true
    }
    active = ''
    sync(mode)
  }
  function restore(requested) {
    let saved = []
    try {
      saved = JSON.parse(sessionStorage.getItem(layoutKey) || '[]')
    } catch {}
    if (!Array.isArray(saved)) saved = []
    const valid = saved.filter((e) => windowApp(e?.id) && e.bounds)
    const recent = [...new Set(valid.map((e) => e.id).reverse())]
    const kept = new Set(
      [
        ...(recent.includes(requested) ? [requested] : []),
        ...recent.filter((id) => id !== requested),
      ].slice(0, WINDOW_LIMIT),
    )
    for (const entry of valid
      .filter((e) => kept.has(e.id))
      .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))) {
      if (records.has(entry.id)) continue
      const r = create(entry.id, restoredBounds(entry.id, entry.bounds))
      r.minimized = !!entry.minimized
    }
    if (Array.isArray(saved)) {
      for (const e of saved) {
        if (find(e?.id)) {
          order.splice(order.indexOf(e.id), 1)
          order.push(e.id)
        }
      }
    }
    if (requested) {
      if (!open(requested, 'none')) next('replace')
    } else showDesktop('none')
  }
  function notifyPageMode(r) {
    r.el
      .querySelector('iframe')
      .contentWindow?.postMessage(
        { type: 'koritsu-page-mode', page: r.id === pageId },
        location.origin,
      )
  }
  function leavePage(mode = 'none') {
    if (!pageId) return
    const r = find(pageId)
    pageId = ''
    document.body.classList.remove('page-session')
    sync(mode)
    r?.el.querySelector<HTMLAnchorElement>('[data-wm="page"]')?.focus({ preventScroll: true })
  }
  function openPage(id, mode = 'push') {
    if (!open(id, 'none')) return false
    const r = find(id)
    r.anim?.cancel()
    pageId = id
    document.body.classList.add('page-session')
    sync(mode)
    r.el.querySelector('iframe').focus({ preventScroll: true })
    return true
  }
  function toggleTiling() {
    tiled = !tiled

    try {
      localStorage.setItem(accountKey('koritsu.tile'), tiled ? 'on' : 'off')
    } catch {}
    sync('none')
  }
  stage.addEventListener('click', (e) => {
    const r = (e.target as Element).closest<HTMLElement>('[data-window]')?.dataset.window,
      op = (e.target as Element).closest<HTMLElement>('[data-wm]')?.dataset.wm
    if (op === 'close' || op === 'minimize') hide(r, op === 'close')

    if (op === 'clear' && terminalNumber(r))
      find(r)
        .el.querySelector('iframe')
        .contentWindow.postMessage({ type: 'koritsu-clear-terminal' }, location.origin)
    if (op === 'page' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault()
      if (pageId === r) leavePage('push')
      else openPage(r)
    }
  })
  stage.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('.wm-title') && !(e.target as Element).closest('button,a'))
      openPage((e.target as Element).closest<HTMLElement>('[data-window]').dataset.window)
  })
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    const el = (e.target as Element).closest<HTMLElement>('[data-window]')
    if (!el) return
    const r = find(el.dataset.window)
    focus(r.id)
    if ((e.target as Element).closest('button,a') || mobile() || tiled || pageId) return
    const grip = (e.target as Element).closest('[data-grip]'),
      bar = (e.target as Element).closest('.wm-title')
    if (!grip && !bar) return
    const target = grip || bar
    r.anim?.cancel()
    target.setPointerCapture(e.pointerId)
    gesture = {
      r,
      start: { x: e.clientX, y: e.clientY },
      bounds: bounded(r.bounds),
      resize: !!grip,
      pointer: e.pointerId,
    }
    stage.classList.add('wm-dragging')
    e.preventDefault()
  })
  stage.addEventListener('pointermove', (e) => {
    if (!gesture || gesture.pointer !== e.pointerId) return
    const { r, start, bounds, resize } = gesture,
      dx = e.clientX - start.x,
      dy = e.clientY - start.y
    r.bounds = bounded(
      resize
        ? {
            ...bounds,
            w: clamp(bounds.w + dx, Math.min(370, stage.clientWidth), stage.clientWidth - bounds.x),
            h: clamp(
              bounds.h + dy,
              Math.min(205, stage.clientHeight),
              stage.clientHeight - bounds.y,
            ),
          }
        : { ...bounds, x: bounds.x + dx, y: bounds.y + dy },
    )
    draw(r)
  })
  function endGesture() {
    if (gesture) {
      gesture = null
      stage.classList.remove('wm-dragging')
      store()
    }
  }
  stage.addEventListener('pointerup', endGesture)
  stage.addEventListener('lostpointercapture', endGesture)
  stage.addEventListener('keydown', (e) => {
    if (
      !(e.target instanceof HTMLElement && e.target.matches('.wm-title')) ||
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) ||
      mobile() ||
      tiled ||
      pageId
    )
      return
    const r = find((e.target as Element).closest<HTMLElement>('[data-window]').dataset.window)
    const dx = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0,
      dy = e.key === 'ArrowUp' ? -20 : e.key === 'ArrowDown' ? 20 : 0
    const b = bounded(r.bounds)
    r.bounds = bounded(
      e.shiftKey ? { ...b, w: b.w + dx, h: b.h + dy } : { ...b, x: b.x + dx, y: b.y + dy },
    )
    draw(r)
    store()
    e.preventDefault()
  })
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => {
      arrange()
      for (const r of records.values()) draw(r)
    })
  }).observe(stage)
  return {
    open,
    openTogether,
    captureDesk,
    restoreDesk,
    focus,
    hide,
    showDesktop,
    restore,
    records,
    toggleTiling,
    openPage,
    leavePage,
    get page() {
      return pageId
    },
    get tiled() {
      return tiled
    },
    get active() {
      return active
    },
  }
}
