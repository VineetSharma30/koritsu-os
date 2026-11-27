import { username } from './session.ts'
import type { Workspace } from '../../core/types.ts'
import { themes } from '../../core/catalog.ts'
import { updateWorkspace } from '../../core/workspace.ts'
import { wallpapers, selectWallpaper, setMatching, setMotion } from '../appearance/picker.ts'

export const loginStyles = {
  orbital: 'Clockwork Orbital',
  studio: 'Studio Clock',
  horizon: 'Wallpaper Horizon',
}
export const settingValues = {
  login: Object.keys(loginStyles),
  theme: themes.map((t) => t.id),
  wallpaper: wallpapers.map((w) => w.id),
  motion: ['on', 'off'],
  match: ['on', 'off'],
  name: [],
}
export function profile(data: Pick<Workspace, 'profile'>) {
  const user = username(),
    prefs = data.profile || {}
  return {
    username: user,
    name: prefs.displayName || user,
    style: Object.hasOwn(loginStyles, prefs.loginStyle) ? prefs.loginStyle : 'orbital',
  }
}
export function validateSetting(key: string, value: string) {
  if (!Object.hasOwn(settingValues, key))
    throw Error(
      'Use sudo settings with ' +
        Object.keys(settingValues)
          .map((k) => '-' + k)
          .join(', ') +
        '.',
    )
  if (key === 'name') {
    if (!value.trim() || value.length > 60)
      throw Error('Use a display name between 1 and 60 characters.')
  } else if (!settingValues[key].includes(value))
    throw Error('Choose ' + settingValues[key].join(', ') + '.')
}
export async function applySetting(key: string, value: string, generation?: string) {
  validateSetting(key, value)
  if (key === 'login' || key === 'name' || key === 'theme') {
    await updateWorkspace(generation, (w) => {
      if (key === 'theme') w.theme = value
      else {
        w.profile ??= {}
        w.profile[key === 'name' ? 'displayName' : 'loginStyle'] = value.trim()
      }
    })
    if (key === 'theme') setMatching(false)
  } else if (key === 'wallpaper') selectWallpaper(value)
  else if (key === 'motion') setMotion(value === 'on')
  else setMatching(value === 'on')
}
