import { defineConfig } from 'vite'
import { apps } from './src/core/catalog.ts'

export default defineConfig({
  root: 'src',
  publicDir: '../public',
  server: { port: Number(process.env.PORT || 5173) },
  preview: { port: Number(process.env.PORT || 5173) },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  plugins: [
    {
      name: 'koritsu-app-pages',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') throw new Error('Missing desktop entry page')
        for (const { id } of apps) {
          this.emitFile({ type: 'asset', fileName: id + '/index.html', source: page.source })
        }
      },
    },
  ],
})
