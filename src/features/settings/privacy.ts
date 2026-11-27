import { policyHtml } from './policy.ts'
import { collections } from '../../core/catalog.ts'
import { DB_KEY, initial, load } from '../../core/workspace.ts'
import { uid } from '../../core/records.ts'
import { draftPrefix } from '../review/drafts.ts'
import { forgetConnections, historyKey } from '../agent/client.ts'
import { authenticate, googleUser } from '../account/session.ts'
import { hosted } from '../../core/account-scope.ts'

export function privacyView() {
  const data = load(),
    count = collections.reduce((n, c) => n + data[c.id].length, 0)
  return (
    '<section class="settings-group privacy-group"><h2>Your data</h2><p>' +
    count +
    ' organizer records are saved in this browser profile. Your workspace backup includes organizer records, reviews and desktop preferences.</p><button class="button outline" data-action="workspace-control" data-control="backup">Export or restore workspace</button><p>Agent chat and activity are kept in this tab. You can download or clear them separately.</p><div class="privacy-actions"><button class="button outline" data-privacy="export">Download chat</button><button class="button outline" data-privacy="clear">Clear chat and activity</button><button class="button outline" data-privacy="disconnect">Disconnect all providers in this tab</button></div></section>' +
    (hosted ? '<section class="settings-group privacy-group" data-cloud-backup><h2>Account backup</h2><p>Save a copy here to restore on another device. Save again after making changes.</p><div class="privacy-actions"><button disabled class="button outline" data-cloud="save">Save online copy</button><button disabled class="button outline" data-cloud="restore">Restore online copy</button><button disabled class="button outline" data-cloud="delete">Delete online copy</button></div><p role="status">Checking your account…</p></section>' : '') +
    '<section class="settings-group privacy-group"><h2>Privacy policy</h2>' +
    policyHtml +
    '<a href="/privacy/" target="_blank" rel="noopener">Open privacy policy</a></section>' +
    '<details class="settings-group privacy-group"><summary>Erase organizer data</summary><p>This erases tasks, habits, goals, projects, people, notes, day plans and reviews in this browser. Your login and desktop preferences are kept. Export a backup first if you need a copy.</p><form id="erase-organizer">' + (googleUser() ? '<p>Confirm using your recent Google sign-in.</p>' : '<label class="form-field">Confirm your password<input type="password" name="password" required autocomplete="current-password"></label>') + '<button class="button outline" type="submit">Erase organizer records and review drafts</button></form></details><p data-privacy-status role="status"></p>'
  )
}
export function bindPrivacy(root: HTMLElement, notify: (text: string) => void) {
  const online = root.querySelector<HTMLElement>('[data-cloud-backup]')
  if (online) void import('./cloud-backup.ts').then(({ bindCloudBackup }) => bindCloudBackup(online))
  const status = (s: string) => {
    const node = root.querySelector('[data-privacy-status]')
    if (node) node.textContent = s
    notify(s)
  }
  root.querySelectorAll<HTMLButtonElement>('[data-privacy]').forEach(
    (btn) =>
      (btn.onclick = async () => {
        try {
          if (btn.dataset.privacy === 'export') {
            const blob = new Blob([sessionStorage.getItem(historyKey) || '[]'], {
              type: 'application/json',
            })
            const url = URL.createObjectURL(blob),
              a = document.createElement('a')
            a.href = url
            a.download = 'koritsu-agent-chat.json'
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          } else if (btn.dataset.privacy === 'clear') {
            sessionStorage.removeItem(historyKey)
            status('Chat and activity cleared for this tab.')
          } else {
            await forgetConnections()
            status('Provider connections cleared for this tab.')
          }
        } catch (e) {
          status(e.message)
        }
      }),
  )
  const form = root.querySelector<HTMLFormElement>('#erase-organizer')
  form.onsubmit = async (e) => {
    e.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true
    try {
      await authenticate(form.querySelector('input')?.value || '')
      const erase = () => {
        const w = load(),
          empty = initial('empty')
        for (const { id } of collections) Object.assign(w, { [id]: empty[id] })
        w.review = {}
        w.dailyPlans = {}
        w.restoreId = uid()
        localStorage.setItem(DB_KEY, JSON.stringify(w))
        for (const key of Object.keys(localStorage))
          if (key.startsWith(draftPrefix)) localStorage.removeItem(key)
        sessionStorage.removeItem(historyKey)
      }
      if (navigator.locks) await navigator.locks.request(DB_KEY, erase)
      else erase()
      form.reset()
      root.querySelector('.settings-content')!.innerHTML = privacyView()
      bindPrivacy(root, notify)
      status('Organizer records and review drafts erased.')
    } catch (error) {
      status(error.message)
    } finally {
      button.disabled = false
    }
  }
}
