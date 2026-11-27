import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { apps } from './model.js'
await mkdir('dist', { recursive: true })

for (const file of ['index.html', 'styles.css', 'shell.css', 'apps.css', 'boot.js', 'profile.js', 'login.js', 'login.css', 'shell.js', 'sessions.js', 'widgets.js', 'widget-layout.js', 'window-manager.js', 'appearance.js', 'workspace-backup.js', 'review-drafts.js', 'app.js', 'model.js', 'planning.js', 'icons.js', 'terminal.js', 'settings.js', 'shortcuts.js', 'workspace-menu.js', 'desktop.js', 'views.js', 'forms.js', 'assets']) {
  await cp(file, 'dist/' + file, { recursive: true })
}
const shell = await readFile('index.html', 'utf8')
for (const {id:page} of apps) {
  await mkdir('dist/' + page, { recursive: true })
  await writeFile('dist/' + page + '/index.html', shell)
}
console.log('Built Koritsu OS and all '+apps.length+' app routes in dist/')
