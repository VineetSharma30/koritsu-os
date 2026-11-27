import { appById, themes, followUpCadences } from '../core/catalog.ts'
import { esc } from '../ui/html.ts'
import { icon } from '../ui/icons.ts'
function field(
  label: string,
  name: string,
  value: unknown,
  options: {
    type?: string
    choices?: string[]
    required?: boolean
    wide?: boolean
    min?: number
  } = {},
) {
  const { type = 'text', choices, required = false, wide = false, min } = options
  const props = `id="item-${name}" name="${name}" ${required ? 'required' : ''} ${min !== undefined ? 'min="' + min + '"' : ''}`
  let control
  if (choices)
    control = `<select ${props}>${choices.map((c) => `<option ${c === value ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`
  else if (type === 'textarea') control = `<textarea ${props} rows="4">${esc(value)}</textarea>`
  else
    control = `<input ${props} type="${type}" value="${esc(value)}" ${name === 'title' ? 'maxlength="220"' : ''}>`
  return `<div class="form-field ${wide ? 'wide' : ''}"><label for="item-${name}">${esc(label)}</label>${control}</div>`
}
export function formFields(kind, r) {
  const title = field(kind === 'people' ? 'Name' : 'Title', 'title', r.title, {
    required: true,
    wide: true,
  })
  const details = field(kind === 'notes' ? 'Note' : 'Details', 'details', r.details, {
    type: 'textarea',
    wide: true,
  })
  const date = field(
    kind === 'people' ? 'Next follow-up' : kind === 'day-plan' ? 'Date' : 'Due date',
    'due',
    r.due,
    { type: 'date', required: kind === 'day-plan' || !!r.personId },
  )
  const category = field(kind === 'people' ? 'Relationship' : 'Category', 'tag', r.tag)
  if (kind === 'tasks')
    return (
      title +
      date +
      field('Priority', 'priority', r.priority, { choices: ['High', 'Medium', 'Low'] }) +
      category +
      field('Next action', 'nextAction', r.nextAction, { wide: true }) +
      details
    )
  if (kind === 'habits')
    return (
      title +
      category +
      field('Icon', 'icon', r.icon, {
        choices: ['leaf', 'book', 'sunrise', 'sun', 'notes', 'repeat'],
      }) +
      field('Anchor · after what event?', 'anchor', r.anchor, { wide: true }) +
      field('Full · standard version', 'full', r.full, { wide: true }) +
      field('Min · smallest version', 'min', r.min, { wide: true })
    )
  if (kind === 'goals')
    return (
      title +
      field('Current progress', 'current', r.current, { type: 'number', min: 0, required: true }) +
      field('Target', 'target', r.target, { type: 'number', min: 1, required: true }) +
      field('Unit', 'unit', r.unit) +
      date +
      details
    )
  if (kind === 'projects')
    return (
      title +
      field('Status', 'status', r.status, { choices: ['Planning', 'In progress', 'Complete'] }) +
      date +
      field('Next step (optional)', 'nextStep', r.nextStep, { wide: true }) +
      details
    )
  if (kind === 'people')
    return (
      title +
      category +
      date +
      '<div class="form-field"><label for="item-cadence">Follow-up cadence</label><select name="cadence" id="item-cadence">' +
      [...followUpCadences]
        .map(
          ([n, label]) =>
            `<option value="${n}" ${Number(r.cadence || 0) === n ? 'selected' : ''}>${label}</option>`,
        )
        .join('') +
      '</select></div>' +
      field('Last conversation', 'lastConversation', r.lastConversation, {
        type: 'textarea',
        wide: true,
      }) +
      details
    )
  if (kind === 'notes') return title + category + details
  if (kind === 'day-plan')
    return (
      title +
      date +
      category +
      field('Start time (optional)', 'start', r.start, { type: 'time' }) +
      field('End time (optional)', 'end', r.end, { type: 'time' })
    )
}
export function itemForm(kind, record, existing) {
  const app = appById(kind)
  return `<form id="item-form" data-kind="${kind}" data-id="${existing ? esc(record.id) : ''}"><div class="form-grid">${formFields(kind, record)}</div><p class="form-error" role="alert"></p><div class="form-actions">${existing ? `<button type="button" class="delete-button" data-action="request-delete" data-kind="${kind}" data-id="${esc(record.id)}">${icon('trash', 15)} Delete</button>` : ''}<span></span><button class="button outline" type="button" data-action="dismiss">Cancel</button><button class="button primary" type="submit">${existing ? 'Save changes' : 'Create ' + app.singular}</button></div></form>`
}
export function themeMenu(selected) {
  return `<div class="theme-list">${themes.map((t) => `<button class="theme-option ${t.id === selected ? 'selected' : ''}" data-action="set-theme" data-theme="${t.id}" aria-pressed="${t.id === selected}"><span class="swatches">${t.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span><strong>${t.name}</strong>${t.id === selected ? icon('check', 17) : ''}</button>`).join('')}</div>`
}
