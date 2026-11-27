import { accountKey } from '../../core/account-scope.ts'
export const widgetLayoutKey = accountKey('koritsu.widget-layout.v1')
const storageKey = widgetLayoutKey
const directions = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
const limit = (value, min, max) => Math.max(min, Math.min(value, max))
function savedLayouts() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {}
  } catch {
    return {}
  }
}
export function createWidgetLayout(surface: HTMLElement, notice: (message: string) => void) {
  const canvas = surface.querySelector<HTMLElement>('.widget-canvas')
  let editing = false,
    gesture = null,
    rects = new Map(),
    mode = '',
    frame = 0,
    scrollFrame = 0
  const panels = () => [...canvas.querySelectorAll<HTMLElement>('[data-widget]')]
  const footer = surface.parentElement.querySelector<HTMLElement>('.arrange-tools')
  function minimum(id: string) {
    if (id === 'clock') return { w: 197, h: 134 }
    if (id === 'quick-capture') return { w: 132, h: mode === 'phone' ? 44 : 33 }
    return { w: 165, h: 84 }
  }
  function fit(id, box) {
    const min = minimum(id),
      width = canvas.clientWidth
    const w = limit(box.w, Math.min(min.w, width), width),
      h = limit(box.h, min.h, Math.max(min.h, surface.clientHeight))
    return { x: limit(box.x, 0, width - w), y: Math.max(0, box.y), w, h, z: box.z || 1 }
  }
  function paint(el, b) {
    Object.assign(el.style, {
      left: b.x + 'px',
      top: b.y + 'px',
      width: b.w + 'px',
      height: b.h + 'px',
      zIndex: b.z,
    })
    rects.set(el.dataset.widget, b)
  }
  function refresh() {
    if (gesture || !surface.clientWidth) return
    mode = matchMedia('(max-width:680px)').matches ? 'phone' : 'desktop'
    const narrow = mode === 'phone',
      stored = savedLayouts()[mode] || {},
      width = canvas.clientWidth
    const pad = narrow ? 12 : Math.round(Math.min(62, width * 0.035)),
      cards = panels()
    let y = narrow ? 164 : Math.min(48, surface.clientHeight * 0.06)
    rects = new Map()
    for (const el of cards) {
      const id = el.dataset.widget,
        clock = id === 'clock'
      let w = narrow ? width - pad * 2 : Math.min(340, width * 0.4)
      let h: number
      if (id === 'quick-capture') {
        const size = minimum(id)
        w = size.w
        h = size.h
      } else if (clock) {
        if (!narrow) w = Math.min(420, width * 0.5)
        h = narrow ? 144 : 200
      } else {
        const list = el.querySelector('.widget-items')
        const rowHeight = id === 'tasks' ? 44 : 36
        h = Math.min(3, Math.max(1, list.children.length)) * rowHeight + 61
      }
      const original = {
        x: clock || narrow ? pad : width - pad - w,
        y: clock ? (narrow ? 8 : y) : y,
        w,
        h,
        z: 1,
      }
      if (!clock) y += h + 12
      const box = stored[id]
      const valid = box && ['x', 'y', 'w', 'h', 'z'].every((k) => Number.isFinite(box[k]))
      paint(el, fit(id, valid ? box : original))
      if (!el.querySelector('.widget-handles')) {
        const handles = document.createElement('div')
        handles.className = 'widget-handles'
        handles.setAttribute('aria-hidden', 'true')
        for (const dir of directions) {
          const grip = document.createElement('i')
          grip.dataset.edge = dir
          handles.append(grip)
        }
        el.append(handles)
      }
      el.tabIndex = editing ? 0 : -1
      el.querySelector<HTMLElement>('.widget-content').inert = editing
    }
    extent()
  }
  function extent() {
    const bottom = Math.max(0, ...[...rects.values()].map((r) => r.y + r.h))
    canvas.style.height = Math.max(surface.clientHeight, bottom + (editing ? 100 : 12)) + 'px'
  }
  function remember(el) {
    const saved = savedLayouts()
    saved[mode] = { ...saved[mode], [el.dataset.widget]: rects.get(el.dataset.widget) }
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved))
    } catch {
      notice('Layout could not be saved.')
    }
  }
  function arrange(on) {
    if (gesture) finish(false)
    editing = on
    surface.classList.toggle('arranging', on)
    footer.hidden = !on
    refresh()
    if (on) {
      surface.scrollTop = 0
      panels()[0]?.focus({ preventScroll: true })
    } else
      surface.querySelector<HTMLElement>('[data-action="widgets"]')?.focus({ preventScroll: true })
  }
  function reset() {
    const saved = savedLayouts()
    delete saved[mode]
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved))
    } catch {
      notice('Layout could not be saved.')
      return
    }
    surface.scrollTop = 0
    refresh()
    notice('Default widget layout restored.')
  }
  function shape(id, base, dir, dx, dy, maxY) {
    const min = minimum(id),
      width = canvas.clientWidth
    let { x, y, w, h } = base
    if (!dir) {
      x = limit(x + dx, 0, width - w)
      y = limit(y + dy, 0, Math.max(0, maxY - h))
    }
    if (dir.includes('e')) w = limit(w + dx, Math.min(min.w, width - x), width - x)
    if (dir.includes('s')) h = limit(h + dy, min.h, surface.clientHeight)
    if (dir.includes('w')) {
      x = limit(x + dx, 0, x + w - Math.min(min.w, width))
      w = base.x + base.w - x
    }
    if (dir.includes('n')) {
      y = limit(y + dy, Math.max(0, y + h - surface.clientHeight), y + h - min.h)
      h = base.y + base.h - y
    }
    return fit(id, { ...base, x, y, w, h })
  }
  function front(el) {
    const r = rects.get(el.dataset.widget)
    return { ...r, z: Math.max(...[...rects.values()].map((box) => box.z)) + 1 }
  }
  surface.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-widget]')
    if (!editing || !el || gesture || e.button !== 0) return
    const dir = (e.target as HTMLElement).dataset.edge || '',
      base = front(el)
    gesture = {
      el,
      dir,
      base,
      original: rects.get(el.dataset.widget),
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      scroll: surface.scrollTop,
      maxY:
        Math.max(canvas.clientHeight, surface.clientHeight) +
        (mode === 'phone' ? surface.clientHeight * 0.6 : 0),
    }
    paint(el, base)
    el.focus({ preventScroll: true })
    el.setPointerCapture(e.pointerId)
    e.preventDefault()
  })
  function drag() {
    const g = gesture
    if (!g) return
    const dx = g.lastX - g.x,
      dy = g.lastY - g.y + surface.scrollTop - g.scroll
    paint(g.el, shape(g.el.dataset.widget, g.base, g.dir, dx, dy, g.maxY))
    extent()
  }
  function autoScroll() {
    scrollFrame = 0
    if (!gesture) return
    const b = surface.getBoundingClientRect(),
      y = gesture.lastY
    const speed = y > b.bottom - 30 ? 9 : y < b.top + 30 ? -9 : 0
    if (!speed) return
    const before = surface.scrollTop
    surface.scrollTop += speed
    if (before !== surface.scrollTop) {
      drag()
      scrollFrame = requestAnimationFrame(autoScroll)
    }
  }
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerId !== gesture?.pointer) return
    gesture.lastX = e.clientX
    gesture.lastY = e.clientY
    drag()
    if (!scrollFrame) scrollFrame = requestAnimationFrame(autoScroll)
  })
  function finish(save) {
    if (!gesture) return
    const g = gesture
    gesture = null
    cancelAnimationFrame(scrollFrame)
    scrollFrame = 0
    if (save) remember(g.el)
    else paint(g.el, g.original)
    if (g.el.hasPointerCapture(g.pointer)) g.el.releasePointerCapture(g.pointer)
    refresh()
  }
  surface.addEventListener('pointerup', (e) => {
    if (e.pointerId === gesture?.pointer) finish(true)
  })
  for (const type of ['pointercancel', 'lostpointercapture'] as const)
    surface.addEventListener(type, (e) => {
      if (e.pointerId === gesture?.pointer) finish(false)
    })
  surface.addEventListener('keydown', (e) => {
    if (!editing) return
    if (e.key === 'Escape') {
      arrange(false)
      return
    }
    const el = (e.target as Element).closest<HTMLElement>('[data-widget]')
    if (!el || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const step = e.altKey ? 1 : 10,
      dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
      dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
    const box = shape(
      el.dataset.widget,
      front(el),
      e.shiftKey ? (dx ? 'e' : 's') : '',
      dx,
      dy,
      canvas.clientHeight + step,
    )
    paint(el, box)
    remember(el)
    extent()
    el.scrollIntoView({ block: 'nearest' })
  })
  new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(refresh)
  }).observe(surface)
  window.addEventListener('storage', (e) => {
    if (e.key === storageKey) refresh()
  })
  return {
    arrange,
    reset,
    refresh,
    get editing() {
      return editing
    },
    cancelDrag: () => finish(false),
  }
}
