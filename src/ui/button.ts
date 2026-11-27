import { icon } from './icons.ts'

export function button(action: string, label: string, ico: string, kind = 'button', extra = '') {
  return `<button type="button" class="${kind}" data-action="${action}" ${extra}>${ico ? icon(ico, 15) : ''}${label}</button>`
}
