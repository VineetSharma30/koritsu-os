import { hosted } from './core/account-scope.ts'
const showLogin = async (prepareDesktop?: () => Promise<unknown>) => {
  const login = await import('./features/account/login.ts')
  return login.showLogin(prepareDesktop)
}
const embedded =
  window.parent !== window &&
  new URLSearchParams(location.search).get('view') === 'app' &&
  window.frameElement?.matches('.wm-window iframe') &&
  window.parent.document.body.classList.contains('desktop-session')
if (location.pathname.replace(/\/$/, '') === '/privacy') {
  const { policyHtml } = await import('./features/settings/policy.ts')
  document.title = 'Privacy policy · Koritsu OS'
  document.querySelector('#shell').innerHTML =
    '<main class="public-policy"><a href="/">Koritsu OS</a><h1>Privacy policy</h1>' +
    policyHtml +
    '</main>'
} else {
  async function start() {
    const verified = hosted && await (await import('./features/account/hosted.ts')).initializeAccount()
    // Workspace modules capture their storage keys when loaded.
    const { signedIn } = await import('./features/account/session.ts')
    if (embedded && (!hosted || verified)) {
      document.body.classList.add('embedded')
      await import('./apps/controller.ts')
      return
    }
    const openDesktop = () => import('./desktop/shell.ts')
    if (verified || (!hosted && await signedIn())) await openDesktop()
    else await showLogin(openDesktop)
    window.addEventListener('pageshow', async (e) => {
      if (e.persisted && hosted) location.reload()
      else if (e.persisted && !(await signedIn())) await showLogin()
    })
  }
  try { await start() } catch {
    const shell = document.querySelector('#shell')!
    shell.innerHTML = '<main class="public-policy"><h1>Could not open the desktop</h1><p>Check your connection and try again.</p><button type="button">Try again</button></main>'
    shell.querySelector('button')!.onclick = () => location.reload()
  }
}
