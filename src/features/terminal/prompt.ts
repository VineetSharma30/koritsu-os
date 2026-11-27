import { suggestFlags, suggestCommand, completeCommand } from './commands.ts'
import type { TerminalLine } from './types.ts'

export function bindSuggestions(input: HTMLInputElement, history: TerminalLine[]) {
  const ghost = input.parentElement.querySelector<HTMLElement>('.term-ghost'),
    prefix = ghost.firstElementChild,
    suffix = ghost.lastElementChild as HTMLElement
  const row = document.createElement('div')
  row.className = 'term-options'
  row.hidden = true
  row.setAttribute('role', 'group')
  input.form.after(row)
  let composing = false,
    lastText: string | null = null,
    options: ReturnType<typeof suggestFlags> = null,
    selected = 0
  const atEnd = () =>
    !composing &&
    document.activeElement === input &&
    input.selectionStart === input.value.length &&
    input.selectionEnd === input.value.length
  function refresh() {
    const text = atEnd() ? input.value : null
    if (text !== lastText) {
      lastText = text
      selected = 0
      options = text ? suggestFlags(text) : null
      const scroll = row.parentElement,
        atBottom = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 3
      row.replaceChildren()
      row.hidden = !options
      if (options) {
        const label = document.createElement('span')
        label.textContent = options.label
        row.setAttribute('aria-label', options.label)
        row.append(label)
        options.choices.forEach(({ label }, i) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.tabIndex = -1
          button.dataset.choice = String(i)
          button.textContent = label
          button.disabled = !!options.preview
          row.append(button)
        })
        if (atBottom) scroll.scrollTop = scroll.scrollHeight
      }
    }
    const activeChoice = options && !options.preview ? options.choices[selected] : null
    for (const button of row.querySelectorAll('button'))
      button.classList.toggle(
        'selected',
        !!activeChoice && Number(button.dataset.choice) === selected,
      )
    const suggestion = activeChoice?.line || (text ? suggestCommand(text, history, options) : '')
    prefix.textContent = suggestion ? input.value : ''
    suffix.textContent = suggestion.slice(input.value.length)
    ghost.hidden = !suffix.textContent
    ghost.scrollLeft = input.scrollLeft
    return suggestion
  }
  function accept(value: string) {
    input.value = value
    input.setSelectionRange(value.length, value.length)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  input.addEventListener('keydown', (e) => {
    if (
      e.altKey &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.isComposing &&
      atEnd() &&
      ['ArrowDown', 'ArrowUp'].includes(e.key) &&
      options &&
      !options.preview
    ) {
      e.preventDefault()
      e.stopPropagation()
      selected =
        (selected + (e.key === 'ArrowDown' ? 1 : -1) + options.choices.length) %
        options.choices.length
      refresh()
      return
    }
    if (
      !['Tab', 'ArrowRight'].includes(e.key) ||
      e.shiftKey ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.isComposing ||
      !atEnd()
    )
      return
    const value = refresh() || (e.key === 'Tab' && completeCommand(input.value))
    if (value) {
      e.preventDefault()
      accept(value)
    }
  })
  suffix.addEventListener('pointerdown', (e) => {
    if (e.button === 0) e.preventDefault()
  })
  suffix.addEventListener('click', () => {
    const value = refresh()
    if (value) accept(value)
  })
  row.addEventListener('pointerdown', (e) => {
    if (e.button === 0) e.preventDefault()
  })
  row.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button')
    if (button && options && !options.preview)
      accept(options.choices[Number(button.dataset.choice)].line)
  })
  for (const event of ['focus', 'input', 'selectionchange', 'select', 'pointerup', 'keyup'])
    input.addEventListener(event, refresh)
  input.addEventListener('blur', () => {
    lastText = null
    options = null
    row.hidden = true
    ghost.hidden = true
    suffix.textContent = ''
  })
  input.addEventListener('scroll', () => {
    ghost.scrollLeft = input.scrollLeft
  })
  input.addEventListener('compositionstart', () => {
    composing = true
    refresh()
  })
  input.addEventListener('compositionend', () => {
    composing = false
    refresh()
  })
}
