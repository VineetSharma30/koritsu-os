import { defineConfig, loadEnv } from 'vite'
import { createBridge } from './server/bridge.ts'
import { apps } from './src/core/catalog.ts'

export default defineConfig(({ mode }) => ({
  root: 'src',
  envDir: '..',
  publicDir: '../public',
  server: { port: Number(process.env.PORT || 5173) },
  preview: { port: Number(process.env.PORT || 5173) },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  plugins: [
    {
      name: 'koritsu-connections',
      configureServer(server) {
        server.middlewares.use(
          createBridge({ ...loadEnv(mode, process.cwd(), ''), ...process.env }),
        )
      },
      configurePreviewServer(server) {
        server.middlewares.use(
          createBridge({ ...loadEnv(mode, process.cwd(), ''), ...process.env }),
        )
      },
    },
    {
      name: 'koritsu-app-pages',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') throw new Error('Missing desktop entry page')
        for (const { id } of [...apps, { id: 'privacy' }]) {
          this.emitFile({ type: 'asset', fileName: id + '/index.html', source: page.source })
        }
      },
    },
  ],
}))
