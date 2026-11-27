import { signedIn } from './features/account/session.ts'
const showLogin = async (prepareDesktop?: () => Promise<unknown>) => {
  const login = await import('./features/account/login.ts')
  return login.showLogin(prepareDesktop)
}
const embedded =
  window.parent !== window &&
  new URLSearchParams(location.search).get('view') === 'app' &&
  window.frameElement?.matches('.wm-window iframe') &&
  window.parent.document.body.classList.contains('desktop-session')
if (embedded) {
  document.body.classList.add('embedded')
  await import('./apps/controller.ts')
} else {
  const openDesktop = () => import('./desktop/shell.ts')
  if (await signedIn()) await openDesktop()
  else await showLogin(openDesktop)
  window.addEventListener('pageshow', async (e) => {
    if (e.persisted && !(await signedIn())) await showLogin()
  })
}
