import type { Workspace } from '../core/types.ts'
import { capture } from '../core/planning.ts'
import { captureFollowUp, parsePromise, suggestClient } from '../core/follow-ups.ts'
import { updateWorkspace } from '../core/workspace.ts'
import { esc } from '../ui/html.ts'

const captureTypes = [
  ['tasks', 'Task'],
  ['habits', 'Habit'],
  ['notes', 'Note'],
  ['client', 'Client follow-up'],
] as const

export function bindCapture(
  body: Element,
  data: Workspace,
  saved: (data: Workspace, message: string) => void,
  initialPerson?: string,
) {
  const people = [...data.people].sort((a, b) => a.title.localeCompare(b.title))
  const nameCounts = new Map<string, number>()
  for (const p of people) {
    const key = p.title.toLowerCase()
    nameCounts.set(key, (nameCounts.get(key) || 0) + 1)
  }
  body.innerHTML = `<form id="quick-capture-form">
    <fieldset class="capture-types"><legend>Save as</legend>${captureTypes
      .map(
        ([value, label]) =>
          `<label><input type="radio" name="kind" value="${value}" ${value === (initialPerson ? 'client' : 'tasks') ? 'checked' : ''}> ${label}</label>`,
      )
      .join('')}</fieldset>
    <label class="form-field">Quick entry<textarea required name="text" rows="2"></textarea></label>
    <fieldset class="client-fields" hidden disabled>
      <div class="form-field"><label for="capture-contact">Contact</label><select required name="contact" id="capture-contact"><option value="">Choose a contact</option>${people
        .map((p, i) => {
          const duplicate = nameCounts.get(p.title.toLowerCase()) > 1
          return `<option value="id:${esc(p.id)}">${esc(p.title)}${duplicate ? ' · ' + esc(p.details || p.tag || 'Contact') + ' (#' + (i + 1) + ')' : ''}</option>`
        })
        .join('')}<option value="new">Create a new contact…</option></select></div>
      <label class="form-field" hidden>New contact name<input name="newName" maxlength="220" autocomplete="off"></label>
      <label class="form-field">Due date<input required type="date" name="due"></label>
      <label class="form-field">Last conversation (optional)<textarea name="conversation" rows="2" maxlength="2000"></textarea></label>
    </fieldset>
    <p class="form-error" role="alert"></p>
    <div class="capture-actions"><small>Enter to save · Shift + Enter for a new line</small><button type="submit" class="button primary">Capture</button></div></form>`
  const form = body.querySelector('form')
  const fields = form.querySelector<HTMLFieldSetElement>('.client-fields')
  const entry = form.querySelector<HTMLTextAreaElement>('[name=text]')
  const contact = form.querySelector<HTMLSelectElement>('[name=contact]')
  const newName = form.querySelector<HTMLInputElement>('[name=newName]')
  const due = form.querySelector<HTMLInputElement>('[name=due]')
  const conversation = form.querySelector<HTMLTextAreaElement>('[name=conversation]')
  const kind = () => form.querySelector<HTMLInputElement>('[name=kind]:checked').value
  const person = () => people.find((p) => contact.value === 'id:' + p.id)
  let fixedContact = !!initialPerson,
    fixedDate = false
  if (initialPerson) contact.value = 'id:' + initialPerson
  const update = () => {
    const client = kind() === 'client'
    fields.hidden = fields.disabled = !client
    entry.placeholder = {
      tasks: 'Pick up groceries',
      habits: 'Read before bed',
      notes: 'What’s on your mind?',
      client: 'Send Anya the revised quote on Friday',
    }[kind()]
    if (!client) return
    const parsed = parsePromise(entry.value)
    if (!fixedDate) due.value = parsed.due
    if (!fixedContact) {
      const guess = suggestClient(parsed.title, people)
      contact.value = guess.personId ? 'id:' + guess.personId : guess.name ? 'new' : ''
      newName.value = guess.name
    }
    newName.closest('label').hidden = newName.disabled = contact.value !== 'new'
    newName.required = !newName.disabled
    conversation.placeholder = person()?.lastConversation || 'What did you last discuss?'
  }
  entry.oninput = update
  contact.onchange = () => {
    fixedContact = true
    update()
  }
  newName.oninput = () => {
    fixedContact = true
  }
  due.oninput = () => {
    fixedDate = true
  }
  form.querySelectorAll<HTMLInputElement>('[name=kind]').forEach((r) => {
    r.onchange = () => {
      update()
      entry.focus()
    }
  })
  update()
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
    const mode = kind(),
      text = entry.value
    const input = {
      text,
      personId: person()?.id || '',
      newName: contact.value === 'new' ? newName.value : '',
      due: due.value,
      conversation: conversation.value,
      previousConversation: person()?.lastConversation,
    }
    try {
      const result = await updateWorkspace(data.restoreId, (w) => {
        if (mode === 'client') captureFollowUp(w, input)
        else capture(w, mode, text)
      })
      saved(
        result.workspace,
        mode === 'client'
          ? 'Follow-up saved for ' + input.due + '.'
          : { tasks: 'Task captured.', habits: 'Habit added.', notes: 'Note captured.' }[mode],
      )
    } catch (error) {
      form.querySelector('.form-error').textContent = error.message
    } finally {
      delete form.dataset.writing
    }
  }
}
