import { readFile } from 'node:fs/promises'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const appVersion = process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now().toString(36)}`

const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  enforce: 'post',
  async generateBundle(_, bundle) {
    const source = await readFile(new URL('./src/sw.js', import.meta.url), 'utf8')
    const assets = Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => `/${name}`)
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: source
        .replace('${__APP_VERSION__}', appVersion)
        .replace('...__APP_ASSETS__', assets.map(asset => `'${asset}'`).join(',\n  '))
    })
  }
})

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion)
  },
  plugins: [react(), serviceWorker()]
})
