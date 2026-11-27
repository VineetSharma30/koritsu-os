import { hostedAccount } from '../account/hosted.ts'
import { exportWorkspace, restoreWorkspace } from '../../core/backup.ts'

export async function bindCloudBackup(panel: HTMLElement) {
  const { client, user } = hostedAccount()
  if (!user) return
  const table = () => client.from('workspace_backups')
  const owner = user.id
  const status = panel.querySelector<HTMLElement>('[role=status]')!
  const buttons = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
  let revision: string | null = null
  function disable(busy: boolean) {
    for (const b of buttons) b.disabled = busy || (b.dataset.cloud !== 'save' && !revision)
  }
  try {
    const { data, error } = await table().select('revision').eq('owner_id', owner).maybeSingle()
    if (error) throw error
    revision = data?.revision || null
    status.textContent = revision ? 'You have an online copy.' : 'No online copy yet.'
    disable(false)
  } catch {
    status.textContent = 'Could not reach your backup. Reopen Privacy & data to retry.'
    return
  }
  for (const button of buttons)
    button.onclick = async () => {
      const action = button.dataset.cloud
      if (
        action === 'restore' &&
        !confirm('Replace this device’s workspace with your online copy?')
      )
        return
      if (
        action === 'delete' &&
        !confirm('Delete your online copy? Your workspace on this device will stay here.')
      )
        return
      disable(true)
      try {
        if (action === 'save') {
          const row = {
            owner_id: owner,
            revision: crypto.randomUUID(),
            snapshot: exportWorkspace('', false),
          }
          const result = revision
            ? await table()
                .update(row)
                .eq('owner_id', owner)
                .eq('revision', revision)
                .select('revision')
                .single()
            : await table().insert(row).select('revision').single()
          if (result.error) throw result.error
          revision = row.revision
          status.textContent = 'Saved a copy of this workspace to your account.'
        } else if (action === 'restore') {
          const { data, error } = await table()
            .select('snapshot')
            .eq('owner_id', owner)
            .eq('revision', revision)
            .single()
          if (error) throw error
          await restoreWorkspace(data.snapshot)
          window.top!.location.reload()
        } else {
          const { error } = await table()
            .delete()
            .eq('owner_id', owner)
            .eq('revision', revision)
            .select('revision')
            .single()
          if (error) throw error
          revision = null
          status.textContent = 'Online copy deleted.'
        }
      } catch (e) {
        status.textContent =
          e instanceof Error
            ? e.message
            : 'Could not apply this change. Reopen Privacy & data to check the latest copy.'
      } finally {
        disable(false)
      }
    }
}
