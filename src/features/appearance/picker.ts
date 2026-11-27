import { accountKey } from '../../core/account-scope.ts'
import { themes } from '../../core/catalog.ts'
import { icon } from '../../ui/icons.ts'

const ryoku = '/assets/ryoku/'
const ryokuRepo =
  'https://github.com/Ryoku-dev/ryoku/blob/0bf11741b22f69f22ad2733025671c7d0a5e1a47/ryoku/assets/'
const animeRepo =
  'https://github.com/adiambassador/wallpapers/blob/784855b0daa244d7e5c63cc622e3d560a72f478c/'
function ryokuStill(id, name, theme, file, original) {
  return {
    id,
    name,
    theme,
    image: ryoku + file,
    collection: 'Ryoku wallpaper collection',
    source: ryokuRepo + original,
  }
}
function animeLoop(id, name, theme, folder) {
  const base = '/assets/anime/' + id
  return {
    id,
    name,
    theme,
    image: base + '.jpg',
    video: base + '.mp4',
    collection: 'Caelestia-AW wallpaper collection',
    source: animeRepo + folder + '/' + id + '.1920x1080.mp4',
  }
}
interface Wallpaper {
  id: string
  name: string
  theme: string
  image: string
  video?: string
  source?: string
  collection?: string
}
export const wallpapers: Wallpaper[] = [
  { id: 'olive-range', name: 'Olive Dusk', image: '/assets/olive-range.webp', theme: 'olive' },
  ryokuStill(
    'moonlit-ruins',
    'Moonlit Ruins',
    'blue',
    'gallery/moonlit-ruins.webp',
    'wallpapers/1004017-colorized.png',
  ),
  ryokuStill(
    'mountain-lane',
    'Mountain Lane',
    'teal',
    'gallery/mountain-lane.webp',
    'wallpapers/138032536_p0.jpg',
  ),
  ryokuStill(
    'blue-balcony',
    'Blue Balcony',
    'blue',
    'gallery/blue-balcony.webp',
    'wallpapers/139396752_p0.jpg',
  ),
  ryokuStill(
    'midnight-bus-stop',
    'Midnight Bus Stop',
    'ember',
    'gallery/midnight-bus-stop.webp',
    'wallpapers/wallhaven-9orlxx.jpg',
  ),
  ryokuStill(
    'manga-rooftop',
    'Manga Rooftop',
    'olive',
    'gallery/manga-rooftop.webp',
    'wallpapers/wallhaven-oglzx7.jpg',
  ),
  ryokuStill(
    'indigo-wave',
    'Indigo Wave',
    'blue',
    'gallery/indigo-wave.webp',
    'wallpapers/wallhaven-yqv2wx.jpg',
  ),
  ryokuStill('default', 'Ryoku Default', 'olive', 'default.webp', 'rices/default/wall.webp'),
  ryokuStill('noc', 'Noc', 'blue', 'noc.webp', 'rices/noc/wall.webp'),
  ryokuStill(
    'new-ryoku',
    'New Ryoku',
    'rose',
    'new-ryoku.webp',
    'wallpapers/new-ryoku-walls-v0-jk6dv9e00s2h1.webp',
  ),
  ryokuStill('lain', 'Lain Walk', 'blue', 'lain-walk.webp', 'wallpapers/lain-walk.jpg'),
  ryokuStill(
    'wall-8130',
    'Monochrome',
    'olive',
    'wall-8130.webp',
    'wallpapers/8130a652e2f58b7d1cb911b53b404392.webp',
  ),
  animeLoop('gojo-neon-nights', 'Gojo Neon Nights', 'rose', 'jjk'),
  animeLoop('frieren-the-slayer', 'Frieren the Slayer', 'olive', 'not_yet_categorized'),
  animeLoop('asuna-sword-grace', 'Asuna Sword Grace', 'teal', 'not_yet_categorized'),
  animeLoop('hatsune-miku-night', 'Hatsune Miku Night', 'blue', 'not_yet_categorized'),
]
const retiredWallpapers = new Map([
  ['aurora', 'hatsune-miku-night'],
  ['aurora-veil', 'hatsune-miku-night'],
  ['alps', 'gojo-neon-nights'],
  ['ember-drift', 'gojo-neon-nights'],
])
export const wallpaperKey = accountKey('koritsu.wallpaper.v1'),
  motionKey = accountKey('koritsu.motion.v1'),
  matchKey = accountKey('koritsu.match-wallpaper.v1')
function setting(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export const motionPreference = () => setting(motionKey) !== 'off'
export const matchesWallpaper = () => setting(matchKey) === 'on'
export const setMotion = (on) => localStorage.setItem(motionKey, on ? 'on' : 'off')
export const setMatching = (on) => localStorage.setItem(matchKey, on ? 'on' : 'off')
export function getWallpaper() {
  const saved = setting(wallpaperKey)
  const id = retiredWallpapers.get(saved) ?? saved
  return wallpapers.find((w) => w.id === id) || wallpapers[0]
}
export const effectiveTheme = (manual) => (matchesWallpaper() ? getWallpaper().theme : manual)
export function selectWallpaper(id) {
  if (wallpapers.some((w) => w.id === id)) localStorage.setItem(wallpaperKey, id)
}
function choice(w, selected) {
  return `<button type="button" class="wall-choice" data-wall="${w.id}" aria-pressed="${selected.id === w.id}"><img loading="lazy" decoding="async" src="${w.image}" alt=""><span>${w.name}${selected.id === w.id ? icon('check', 14) : ''}</span></button>`
}
function toggle(title, description, attr, on) {
  return `<div class="motion-row"><div><strong>${title}</strong><small>${description}</small></div><button type="button" class="motion-toggle" ${attr} aria-label="${title}" aria-pressed="${on}"><i></i>${on ? 'On' : 'Off'}</button></div>`
}
export function appearancePicker(manual) {
  const wall = getWallpaper(),
    theme = effectiveTheme(manual)
  const group = (live) =>
    wallpapers
      .filter((w) => Boolean(w.video) === live)
      .map((w) => choice(w, wall))
      .join('')
  const palettes = themes
    .map(
      (t) =>
        `<button data-palette="${t.id}" aria-pressed="${theme === t.id}"><i style="background:linear-gradient(90deg,${t.colors[1]} 50%,${t.colors[2]} 50%)"></i>${t.name}</button>`,
    )
    .join('')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const source = wall.source
    ? `<span>${wall.collection}</span><a href="${wall.source}" target="_blank" rel="noopener">View source ↗</a>`
    : '<span>Original Koritsu mountain artwork</span>'
  return `<div class="appearance-body">
    <h3>Anime live wallpapers</h3><div class="wall-choices live-choices">${group(true)}</div>
    ${toggle('Play video wallpapers', reduce ? 'Paused by your device’s reduced-motion setting.' : 'Play the selected loop on the desktop.', 'data-motion', motionPreference())}
    <h3>Static wallpapers</h3><div class="wall-choices">${group(false)}</div>
    <h3>Shell palette</h3><div class="palette-choices">${palettes}</div>
    ${toggle('Match wallpaper', 'Use the selected wallpaper’s palette across all apps.', 'data-match', matchesWallpaper())}
    <div class="wall-credit">${source}</div></div>`
}
