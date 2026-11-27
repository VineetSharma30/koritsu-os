import { accountKey } from './account-scope.ts'
import type { Workspace } from './types.ts'
import { shift } from './dates.ts'
import { collections, themes, followUpCadences } from './catalog.ts'
import { DB_KEY, load } from './workspace.ts'
import { uid } from './records.ts'
import {
  getWallpaper,
  wallpapers,
  wallpaperKey,
  motionKey,
  matchKey,
} from '../features/appearance/picker.ts'
import { selectedWidgets, widgetIds, widgetsKey } from '../desktop/widgets/board.ts'
import { widgetLayoutKey } from '../desktop/widgets/layout.ts'
import { layoutKey, WINDOW_LIMIT } from '../desktop/windows/manager.ts'
import { windowApp } from '../desktop/sessions.ts'
import { draftPrefix, reviewFields } from '../features/review/drafts.ts'
import { loginStyles } from '../features/account/profile.ts'
import { energyLevels } from './planning.ts'

const format = 'koritsu-workspace'
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const day = (value) =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && shift(value, 0) === value
const validRect = (value) =>
  object(value) &&
  ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(value[k])) &&
  typeof value.w === 'number' &&
  value.w > 0 &&
  typeof value.h === 'number' &&
  value.h > 0
function requireValue(ok: unknown, part: string): asserts ok {
  if (!ok) throw Error('Invalid ' + part + ' in workspace backup.')
}
function draftKeys() {
  return Object.keys(localStorage).filter((key) => key.startsWith(draftPrefix))
}
function reflections(records) {
  return (
    object(records) &&
    Object.entries(records).every(
      ([week, fields]) =>
        day(week) &&
        object(fields) &&
        Object.entries(fields).every(([k, v]) => reviewFields.includes(k) && typeof v === 'string'),
    )
  )
}

export function exportWorkspace(active, page) {
  const drafts = {}
  for (const key of draftKeys()) {
    const [week, field] = key.slice(draftPrefix.length).split('.')
    if (!day(week) || !reviewFields.includes(field)) continue
    drafts[week] ??= {}
    drafts[week][field] = localStorage.getItem(key)
  }
  const workspace = load()
  delete workspace.restoreId
  return {
    format,
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace,
    drafts,
    desktop: {
      wallpaper: getWallpaper().id,
      motion: localStorage.getItem(motionKey) !== 'off',
      matchWallpaper: localStorage.getItem(matchKey) === 'on',
      tiled: localStorage.getItem(accountKey('koritsu.tile')) !== 'off',
      widgets: selectedWidgets(),
      layouts: JSON.parse(localStorage.getItem(widgetLayoutKey) || '{}'),
      windows: JSON.parse(sessionStorage.getItem(layoutKey) || '[]'),
      active,
      page: !!page,
    },
  }
}

function validateRecords(data: Workspace) {
  if (data?.dailyPlans !== undefined) {
    requireValue(object(data.dailyPlans), 'daily plans')
    for (const [date, plan] of Object.entries(data.dailyPlans)) {
      requireValue(
        day(date) &&
          object(plan) &&
          ['', ...energyLevels].includes(plan.energy) &&
          typeof plan.notes === 'string' &&
          plan.notes.length <= 2000,
        'day details',
      )
      requireValue(
        Array.isArray(plan.rocks) &&
          plan.rocks.length <= 3 &&
          plan.rocks.every(
            (r) =>
              object(r) &&
              typeof r.id === 'string' &&
              r.id &&
              typeof r.title === 'string' &&
              r.title.trim() &&
              r.title.length <= 220 &&
              typeof r.done === 'boolean',
          ) &&
          new Set(plan.rocks.map((r) => r.id)).size === plan.rocks.length,
        'Big Rocks',
      )
    }
  }
  requireValue(
    object(data) &&
      data.version === 1 &&
      themes.some((t) => t.id === data.theme) &&
      reflections(data.review),
    'workspace',
  )
  if (data.profile !== undefined) {
    const p = data.profile
    requireValue(
      object(p) &&
        (p.loginStyle === undefined || Object.hasOwn(loginStyles, p.loginStyle)) &&
        (p.displayName === undefined ||
          (typeof p.displayName === 'string' &&
            p.displayName.trim() &&
            p.displayName.length <= 60)),
      'profile settings',
    )
  }
  if (data.deskLayouts !== undefined) {
    const ids = new Set()
    requireValue(Array.isArray(data.deskLayouts), 'saved desks')
    for (const d of data.deskLayouts) {
      requireValue(
        object(d) &&
          typeof d.id === 'string' &&
          d.id &&
          !ids.has(d.id) &&
          typeof d.name === 'string' &&
          d.name.trim() &&
          d.name.length <= 60,
        'desk name',
      )
      ids.add(d.id)
      requireValue(
        Array.isArray(d.windows) &&
          d.windows.length > 0 &&
          d.windows.length <= WINDOW_LIMIT &&
          d.windows.every(
            (w) => object(w) && typeof w.id === 'string' && windowApp(w.id) && validRect(w.bounds),
          ),
        'desk windows',
      )
      const windows = new Set(d.windows.map((w) => w.id))
      requireValue(
        windows.size === d.windows.length &&
          Array.isArray(d.stack) &&
          d.stack.length === windows.size &&
          new Set(d.stack).size === windows.size &&
          d.stack.every((id) => windows.has(id)) &&
          windows.has(d.active) &&
          typeof d.page === 'boolean' &&
          typeof d.tiled === 'boolean',
        'desk layout',
      )
    }
  }
  for (const { id } of collections) {
    const list = data[id],
      seen = new Set()
    requireValue(Array.isArray(list), id)
    for (const record of list) {
      const r: unknown = record
      requireValue(
        object(r) &&
          typeof r.id === 'string' &&
          r.id.length &&
          !seen.has(r.id) &&
          typeof r.title === 'string' &&
          r.title.trim(),
        id,
      )
      seen.add(r.id)
      for (const k of [
        'details',
        'tag',
        'unit',
        'icon',
        'anchor',
        'full',
        'min',
        'nextStep',
        'nextAction',
        'sourceRock',
        'sourceNote',
      ])
        requireValue(r[k] === undefined || typeof r[k] === 'string', id)
      for (const k of ['due', 'completed', 'updated', 'contacted', 'sentOn'])
        requireValue(r[k] === undefined || r[k] === '' || day(r[k]), id)
      if (id === 'tasks')
        requireValue(
          typeof r.priority === 'string' &&
            ['High', 'Medium', 'Low'].includes(r.priority) &&
            typeof r.done === 'boolean',
          id,
        )
      if (id === 'people' && r.lastConversation !== undefined)
        requireValue(typeof r.lastConversation === 'string', 'conversation note')
      if (id === 'tasks' && (r.personId !== undefined || r.sentOn !== undefined))
        requireValue(
          typeof r.personId === 'string' &&
            day(r.due) &&
            Array.isArray(data.people) &&
            data.people.some((p) => p?.id === r.personId),
          'linked client follow-up',
        )
      if (id === 'projects')
        requireValue(
          typeof r.status === 'string' &&
            ['Planning', 'In progress', 'Complete'].includes(r.status),
          id,
        )
      if (id === 'habits') requireValue(Array.isArray(r.days) && r.days.every(day), id)
      if (id === 'habits' && r.minDays !== undefined) {
        const checked = new Set(Array.isArray(r.days) ? r.days : [])
        requireValue(Array.isArray(r.minDays) && r.minDays.every((d) => checked.has(d)), id)
      }
      if (id === 'people' && r.contactDays !== undefined)
        requireValue(Array.isArray(r.contactDays) && r.contactDays.every(day), id)
      if (id === 'people' && r.cadence !== undefined)
        requireValue(typeof r.cadence === 'number' && followUpCadences.has(r.cadence), id)
      if (id === 'goals')
        requireValue(
          typeof r.current === 'number' &&
            typeof r.target === 'number' &&
            Number.isFinite(r.current) &&
            Number.isFinite(r.target) &&
            r.current >= 0 &&
            r.target > 0,
          id,
        )
      if (id === 'day-plan') {
        const time = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
        const untimed = r.start === '' && r.end === ''
        requireValue(day(r.due) && (untimed || (time(r.start) && time(r.end) && r.start < r.end)), id)
        requireValue(r.taskId === undefined || typeof r.taskId === 'string', id)
      }
    }
  }
}

export function validateBackup(backup) {
  requireValue(backup?.format === format && backup.version === 1, 'file format or version')
  validateRecords(backup.workspace)
  requireValue(reflections(backup.drafts), 'review drafts')
  const d = backup.desktop
  requireValue(
    object(d) &&
      wallpapers.some((w) => w.id === d.wallpaper) &&
      ['motion', 'matchWallpaper', 'tiled', 'page'].every((k) => typeof d[k] === 'boolean'),
    'desktop settings',
  )
  requireValue(Array.isArray(d.widgets) && d.widgets.every((k) => widgetIds.includes(k)), 'widgets')
  requireValue(
    object(d.layouts) &&
      Object.entries(d.layouts).every(
        ([mode, boxes]) =>
          ['desktop', 'phone'].includes(mode) &&
          object(boxes) &&
          Object.entries(boxes).every(
            ([id, box]) =>
              ['clock', ...widgetIds].includes(id) &&
              validRect(box) &&
              object(box) &&
              Number.isFinite(box.z),
          ),
      ),
    'widget positions',
  )
  requireValue(
    Array.isArray(d.windows) &&
      d.windows.length <= WINDOW_LIMIT &&
      d.windows.every(
        (w) =>
          object(w) &&
          typeof w.id === 'string' &&
          windowApp(w.id) &&
          validRect(w.bounds) &&
          typeof w.minimized === 'boolean' &&
          Number.isInteger(w.slot),
      ),
    'windows',
  )
  requireValue(
    new Set(d.windows.map((w) => w.id)).size === d.windows.length &&
      (d.active === '' || d.windows.some((w) => w.id === d.active && !w.minimized)) &&
      (!d.page || d.active),
    'active window',
  )
  return backup
}

export async function restoreWorkspace(backup) {
  validateBackup(backup)
  const apply = () => {
    const d = backup.desktop
    const changes = new Map([
      [wallpaperKey, d.wallpaper],
      [motionKey, d.motion ? 'on' : 'off'],
      [matchKey, d.matchWallpaper ? 'on' : 'off'],
      [accountKey('koritsu.tile'), d.tiled ? 'on' : 'off'],
      [widgetsKey, JSON.stringify(d.widgets)],
      [widgetLayoutKey, JSON.stringify(d.layouts)],
    ])
    for (const key of draftKeys()) changes.set(key, null)
    for (const [week, values] of Object.entries(backup.drafts)) {
      for (const [field, text] of Object.entries(values))
        changes.set(draftPrefix + week + '.' + field, text)
    }
    changes.set(DB_KEY, JSON.stringify({ ...backup.workspace, restoreId: uid() }))
    const before = [],
      previousWindows = sessionStorage.getItem(layoutKey)
    try {
      sessionStorage.setItem(layoutKey, JSON.stringify(d.windows))
      for (const [key, value] of changes) {
        const old = localStorage.getItem(key)
        if (value === null) localStorage.removeItem(key)
        else localStorage.setItem(key, value)
        before.push([key, old])
      }
    } catch (error) {
      for (const [key, old] of before.reverse()) {
        if (old === null) localStorage.removeItem(key)
        else localStorage.setItem(key, old)
      }
      if (previousWindows === null) sessionStorage.removeItem(layoutKey)
      else sessionStorage.setItem(layoutKey, previousWindows)
      throw error
    }
  }
  if (globalThis.navigator?.locks) await navigator.locks.request(DB_KEY, apply)
  else apply()
}
