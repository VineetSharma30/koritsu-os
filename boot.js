import {signedIn} from './profile.js'
import {showLogin} from './login.js'
const embedded=window.parent!==window&&new URLSearchParams(location.search).get('view')==='app'&&
  window.frameElement?.matches('.wm-window iframe')&&window.parent.document.body.classList.contains('desktop-session')
if (embedded) {
  document.body.classList.add('embedded')
  await import('./app.js')
} else {
  const openDesktop=()=>import('./shell.js')
  if(await signedIn())await openDesktop()
  else await showLogin(openDesktop)
  window.addEventListener('pageshow',async e=>{if(e.persisted&&!await signedIn())await showLogin()})
}
