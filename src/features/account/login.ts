import '../../styles/login.css'
import { hosted } from '../../core/account-scope.ts'
import { load, DB_KEY } from '../../core/workspace.ts'
import { esc } from '../../ui/html.ts'
import { getWallpaper, wallpaperKey } from '../appearance/picker.ts'
import { icon, mark } from '../../ui/icons.ts'
import { authenticate, createAccount, googleUser, signedIn, username } from './session.ts'
import { profile, loginStyles } from './profile.ts'

const pad = (n) => String(n).padStart(2, '0')
const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' })

// Draw the rotating clock scales around a fixed reading position on the right.
const windupMs = 1450
function drawDial(canvas: HTMLCanvasElement, now: Date, windup = 0) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    ratio = Math.min(devicePixelRatio || 1, 2)
  if (!w || !h) return
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  const c = canvas.getContext('2d')
  if (!c) return
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, w, h)
  const narrow = w < 720,
    unit = Math.min(w / (narrow ? 590 : 1230), h / (narrow ? 430 : 760), 1.6)
  const sweep = windup ** 3
  const origin = (narrow ? 16 : 36) * unit
  // Keep the final push centred on the readout, including in the mobile clock.
  const pivot = origin + 294 * unit,
    zoom = 1 + 1.8 * windup ** 10
  c.translate(pivot, h / 2)
  c.scale(zoom, zoom)
  c.translate(-pivot, -h / 2)
  c.translate(origin, h / 2)
  c.scale(unit, unit)
  const sec = now.getSeconds(),
    min = now.getMinutes(),
    phase = sec + now.getMilliseconds() / 1000
  for (const [radius, value] of [
    [235, min + phase / 60 + 120 * sweep],
    [362, phase + 240 * sweep],
  ]) {
    c.lineWidth = 1
    for (let i = 0; i < 60; i++) {
      const theta = ((i - value) * Math.PI) / 30
      if (Math.cos(theta) < -0.32) continue
      const major = i % 5 === 0
      c.save()
      c.rotate(theta)
      c.strokeStyle = major ? '#93948d' : '#565750'
      c.beginPath()
      c.moveTo(radius, 0)
      c.lineTo(radius + (major ? 13 : 7), 0)
      c.stroke()
      if (major && Math.abs(Math.sin(theta)) * radius > 28) {
        c.fillStyle = '#aaa9a1'
        c.textAlign = 'right'
        c.textBaseline = 'middle'
        c.font = '14px monospace'
        c.fillText(pad(i), radius - 10, 0)
      }
      c.restore()
    }
  }
  c.fillStyle = '#171815'
  c.strokeStyle = windup > 0.8 ? '#c9cbc2' : '#43453d'
  c.lineWidth = 1.2
  c.beginPath()
  c.roundRect(175, -32, 236, 64, 32)
  c.fill()
  c.stroke()
  c.beginPath()
  c.moveTo(294, -13)
  c.lineTo(294, 13)
  c.stroke()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#eeeee5'
  c.font = '700 90px "Segoe UI", sans-serif'
  c.fillText(pad(now.getHours()), 83, -1)
  c.font = '500 35px "Segoe UI", sans-serif'
  c.fillText(pad(min), 235, -1)
  c.font = '400 27px "Segoe UI", sans-serif'
  c.fillText(pad(sec), 354, -1)
}
let pending = null
export function showLogin(prepareDesktop?: () => Promise<unknown>): Promise<void> {
  if (pending) return pending
  pending = new Promise<void>((resolve) => {
    const dlg = document.createElement('dialog')
    dlg.className = 'login-screen'
    dlg.setAttribute('aria-labelledby', 'login-title')
    dlg.innerHTML = `<header class="login-brand">${mark}<span>koritsu OS</span></header>
      <div class="login-clock"><canvas aria-hidden="true"></canvas><div class="login-calendar"><time></time><small></small><strong></strong></div></div>
      <form class="login-panel"><h1 id="login-title"></h1><p class="login-handle"></p>
      <label class="login-user">Username<input name="username" autocomplete="username" maxlength="31" autocapitalize="none" spellcheck="false" placeholder="Choose a username"></label>
      <label>Password<input type="password" name="password" required></label><p class="login-error" role="alert"></p>
      <label class="setup-choice">Starting workspace<select name="starter"><option value="empty">Start my workspace · empty</option><option value="demo">Explore demo · sample records</option></select></label>
      <button class="login-submit" type="submit"><span></span>${icon('arrow', 17)}</button>
      ${hosted ? '<button class="login-switch" type="button"></button><button class="login-google login-submit" type="button" hidden>Continue with Google</button>' : ''}</form>`
    document.body.append(dlg)
    document.body.classList.add('login-active')
    const form = dlg.querySelector('form'),
      user = form.querySelector<HTMLInputElement>('[name=username]'),
      password = form.querySelector<HTMLInputElement>('[name=password]'),
      canvas = dlg.querySelector('canvas')
    const date = dlg.querySelector('.login-calendar'),
      error = dlg.querySelector('.login-error')
    let creating = false,
      timer,
      frame = 0,
      lastDraw = 0,
      signing = false,
      windupStart = null,
      transition = null
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const canAnimate = () => !motion.matches && !document.hidden
    const circle = 'circle(72vmax at 50% 50%)',
      point = 'circle(0px at 50% 50%)'
    async function play(element, keyframes, duration, easing) {
      transition?.finish()
      if (!canAnimate()) return
      const animation = element.animate(keyframes, { duration, easing, fill: 'both' })
      transition = animation
      try {
        await animation.finished
      } finally {
        animation.cancel()
        if (transition === animation) transition = null
      }
    }
    function animate(stamp) {
      if (stamp - lastDraw >= (windupStart === null ? 40 : 16)) {
        const progress =
          windupStart === null ? 0 : Math.min(1, Math.max(0, stamp - windupStart) / windupMs)
        drawDial(canvas, new Date(), progress)
        lastDraw = stamp
      }
      frame = requestAnimationFrame(animate)
    }
    function syncMotion() {
      cancelAnimationFrame(frame)
      frame = 0
      if (!canAnimate()) {
        transition?.finish()
        return
      }
      if (dlg.dataset.style === 'orbital') frame = requestAnimationFrame(animate)
    }
    function clock() {
      const now = new Date(),
        time = date.querySelector('time')
      time.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes())
      time.dateTime = now.toISOString()
      date.querySelector('small').textContent = dateFormat.format(now)
      date.querySelector('strong').textContent = weekday.format(now)
      if (dlg.dataset.style === 'orbital' && !frame) drawDial(canvas, now)
    }
    function paint() {
      const p = profile(username() ? load() : {})
      if (!hosted) creating = !p.username
      dlg.dataset.style = p.style
      dlg.style.setProperty('--login-wall', 'url("' + getWallpaper().image + '")')
      dlg.querySelector('h1').textContent = creating ? 'Create your profile' : hosted ? 'Welcome back' : p.name
      dlg.querySelector('.login-handle').textContent = hosted
        ? creating ? 'Choose a username for your Koritsu account.' : 'Sign in to your Koritsu desktop.'
        : creating
        ? 'Local desktop account'
        : p.username + '@koritsu'
      user.parentElement.hidden = !creating && !hosted
      user.required = creating || hosted
      user.disabled = !creating && !hosted
      user.placeholder = creating ? 'Choose a username' : 'Your username'
      if (hosted) form.querySelector('.login-switch').textContent = creating ? 'Already have an account? Sign in' : 'Create an account'
      form.querySelector<HTMLElement>('.setup-choice').hidden =
        !creating || localStorage.getItem(DB_KEY) !== null
      password.autocomplete = creating ? 'new-password' : 'current-password'
      password.minLength = creating ? 8 : 1
      password.placeholder = creating ? 'At least 8 characters' : 'Enter your password'
      dlg.querySelector('.login-submit span').textContent = creating
        ? 'Create & enter desktop'
        : 'Sign in'
      clock()
      syncMotion()
    }
    function refresh(e) {
      if (e.key === DB_KEY || e.key === wallpaperKey || e.key === 'koritsu.local-account.v1')
        paint()
    }
    dlg.addEventListener('cancel', (e) => e.preventDefault())
    const toggle = form.querySelector<HTMLButtonElement>('.login-switch')
    const google = form.querySelector<HTMLButtonElement>('.login-google')
    if (google) {
      void import('./hosted.ts').then(async ({ googleAvailable, startGoogleLogin }) => {
        if (!(await googleAvailable())) return
        google.hidden = false
        google.onclick = async () => {
          if (signing) return
          google.disabled = true
          try { await startGoogleLogin() } catch (err) {
            error.textContent = err.message
            google.disabled = false
          }
        }
      }).catch(() => {})
    }
    if (toggle) toggle.onclick = () => {
      if (signing) return
      creating = !creating
      password.value = ''
      error.textContent = ''
      paint()
      user.focus()
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (signing) return
      signing = true
      form.querySelector('button').disabled = true
      error.textContent = ''
      try {
        let firstCapture = false
        if (hosted) {
          const { loginWithHandle } = await import('./hosted.ts')
          await loginWithHandle(user.value, password.value, creating, form.querySelector<HTMLSelectElement>('[name=starter]').value)
        } else if (creating)
          firstCapture = await createAccount(
            user.value,
            password.value,
            form.querySelector<HTMLSelectElement>('[name=starter]').value === 'empty'
              ? 'empty'
              : 'demo',
          )
        else await authenticate(password.value, true)
        password.value = ''
        if (prepareDesktop && !hosted) await prepareDesktop()
        form.inert = true
        if (dlg.dataset.style === 'orbital' && canAnimate()) {
          dlg.dataset.phase = 'windup'
          windupStart = performance.now()
          await play(
            form,
            [{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }],
            windupMs,
            'ease-in',
          )
        }
        dlg.dataset.phase = 'unlocking'
        await play(
          dlg,
          [{ clipPath: circle }, { clipPath: point }],
          560,
          'cubic-bezier(.65,0,.35,1)',
        )
        if (hosted) { location.reload(); return }
        clearInterval(timer)
        cancelAnimationFrame(frame)
        motion.removeEventListener('change', syncMotion)
        document.removeEventListener('visibilitychange', syncMotion)
        window.removeEventListener('resize', clock)
        window.removeEventListener('storage', refresh)
        dlg.close()
        dlg.remove()
        document.body.classList.remove('login-active')
        pending = null
        document.dispatchEvent(new Event('koritsu-unlocked'))
        if (firstCapture) document.dispatchEvent(new Event('koritsu-first-capture'))
        resolve()
      } catch (err) {
        form.inert = false
        windupStart = null
        delete dlg.dataset.phase
        paint()
        error.textContent = err.message
        password.select()
        password.focus()
      } finally {
        signing = false
        form.querySelector('button').disabled = false
      }
    })
    dlg.showModal()
    paint()
    ;(creating || hosted ? user : password).focus({ preventScroll: true })
    dlg.dataset.phase = 'entering'
    play(dlg, [{ clipPath: point }, { clipPath: circle }], 1150, 'cubic-bezier(.65,0,.35,1)').then(
      () => {
        if (dlg.dataset.phase === 'entering') delete dlg.dataset.phase
      },
    )
    timer = setInterval(clock, 1000)
    window.addEventListener('resize', clock)
    window.addEventListener('storage', refresh)
    motion.addEventListener('change', syncMotion)
    document.addEventListener('visibilitychange', syncMotion)
  })
  return pending
}

export function profileSettings(data) {
  const p = profile(data)
  return `<form id="profile-settings" class="account-settings"><div class="account-heading"><span class="settings-symbol">${icon('people', 22)}</span><div><h2>Desktop profile</h2><small>${esc(p.username)}@koritsu</small></div></div>
    <label class="form-field">Display name<input name="displayName" value="${esc(p.name)}" maxlength="60" required></label>
    <fieldset class="greeter-options"><legend>Login screen</legend>${Object.entries(loginStyles)
      .map(
        ([id, label]) =>
          `<label><input type="radio" name="loginStyle" value="${id}" ${p.style === id ? 'checked' : ''}><span aria-hidden="true" class="skin-sample sample-${id}">${id === 'orbital' ? '◴' : '08:24'}</span><strong>${label}</strong></label>`,
      )
      .join('')}</fieldset>
    <div class="account-actions"><button type="submit" class="button primary">Save profile</button><button type="button" class="button outline" data-action="workspace-control" data-control="lock">Lock desktop</button></div><p role="status" class="profile-feedback"></p></form>`
}

export function confirmSetting(key: string, value: string): Promise<boolean> {
  const dlg = document.createElement('dialog')
  dlg.className = 'modal sudo-dialog'
  dlg.setAttribute('aria-labelledby', 'sudo-title')
  dlg.innerHTML = `<form><h2 id="sudo-title">Authorize setting change</h2><p>Set <strong>${esc(key)}</strong> to <strong>${esc(value)}</strong>.</p><label class="form-field">Desktop password<input type="password" name="password" autocomplete="current-password" required></label><p class="form-error" role="alert"></p><div class="form-actions"><button class="button outline" type="button">Cancel</button><button type="submit" class="button primary">Apply setting</button></div></form>`
  document.body.append(dlg)
  dlg.showModal()
  const form = dlg.querySelector('form'),
    password = form.querySelector<HTMLInputElement>('[name=password]'),
    submit = form.querySelector<HTMLButtonElement>('[type=submit]')
  if (googleUser()) {
    password.required = false
    password.parentElement.hidden = true
    submit.focus()
  } else password.focus()
  return new Promise((resolve) => {
    dlg.addEventListener(
      'close',
      () => {
        password.value = ''
        dlg.remove()
        resolve(dlg.returnValue === 'apply')
      },
      { once: true },
    )
    form.querySelector<HTMLButtonElement>('[type=button]').onclick = () => dlg.close()
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (submit.disabled) return
      submit.disabled = true
      try {
        await authenticate(password.value)
        if (!(await signedIn())) throw Error('Sign in to the desktop first.')
        if (dlg.open) dlg.close('apply')
      } catch (err) {
        form.querySelector('.form-error').textContent = err.message
        password.select()
        password.focus()
      } finally {
        submit.disabled = false
      }
    }
  })
}
