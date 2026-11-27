const paths = {
  chat: '<path d="M4 4h16v12H9l-5 4V4Z"/><path d="M8 8h8m-8 4h5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  settings:
    '<path d="M4 6h7m6 0h3M4 12h2m6 0h8M4 18h9m6 0h1"/><circle cx="14" cy="6" r="2.5"/><circle cx="9" cy="12" r="2.5"/><circle cx="16" cy="18" r="2.5"/>',
  square: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  overview:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  habits: '<path d="m4 12 5-5 4 4 7-7M15 4h5v5M4 17l3 3 6-6"/>',
  goals:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
  projects:
    '<path d="M3 7V6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 2h18"/>',
  people:
    '<circle cx="9" cy="8" r="3.3"/><path d="M2 20v-2.2c0-3 3-5 7-5s7 2 7 5V20M16 5a3 3 0 0 1 0 6m2 3q4 1 4 5"/>',
  notes: '<path d="M6 3h11l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 0v18m3-13h5m-5 4h5"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m3 0h2"/>',
  review: '<path d="M4 20h17M6 16v-4m5 4V7m5 9V4"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="m6 9 3 3-3 3m6 0h4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  upRight: '<path d="M6 18 18 6M8 6h10v10"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  sunrise: '<path d="M3 17h18M1.5 20h21M7 16a5 5 0 0 1 10 0M12 3v4M3 9l3 2m15-2-3 2"/>',
  palette:
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor" stroke="none"/>',
  wifi: '<path d="M2 8a15.5 15.5 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6.4 6.4 0 0 1 8 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  disk: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 14h18m-5 3h2"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1 12-12-5-5L4 14z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10v7m4-7v7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  focus: '<path d="M8 3H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="3"/>',
  prompt: '<path d="m5 7 5 5-5 5m8 0h6"/>',
  window: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>',
  activity: '<path d="M2 12h4l3-7 5 14 3-7h5"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
  leaf: '<path d="M4 17C2 6 13 7 21 3c0 13-6 18-14 15m-3 4L15 11"/>',
  book: '<path d="M3 4c4-1 6-1 9 2 3-3 5-3 9-2v15c-4-1-6-1-9 2-3-3-5-3-9-2zm9 2v15"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  flame:
    '<path d="M12 2c2 5-4 6-1 10 2-1 3-3 4-5 6 6 6 13-2 15-9 0-11-7-6-13 0 4 2 5 3 5-3-5 3-8 2-12Z"/>',
  minus: '<path d="M5 12h14"/>',
  hash: '<path d="m9 3-2 18m10-18-2 18M3 9h18M2 15h18"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  repeat: '<path d="m16 2 4 4-4 4M3 12V9a3 3 0 0 1 3-3h14M8 22l-4-4 4-4m13-2v3a3 3 0 0 1-3 3H4"/>',
  expand: '<path d="M13 3h8v8m0-8-7 7M10 21H3v-7m0 7 7-7"/>',
}
export function icon(name, size = 18) {
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ''}</svg>`
}
export const mark =
  '<svg class="brand-mark" width="31" height="31" viewBox="0 0 40 40" aria-hidden="true"><path fill="currentColor" d="M2 30 17 5l4.5 7.5L11 30zm14 0 10-17.5L37 30h-7l-4-6-3.5 6z"/></svg>'
