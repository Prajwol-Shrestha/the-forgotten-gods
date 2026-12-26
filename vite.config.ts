import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Dev-only GLB live reload (architecture §22.7): tell the page when a file
 * under public/assets changes (e.g. after `npm run assets`) instead of doing
 * a full page reload; the page reloads the current zone in place.
 */
function assetLiveReload(): Plugin {
  return {
    name: 'aethra-asset-live-reload',
    apply: 'serve',
    configureServer(server) {
      const onChange = (file: string) => {
        const i = file.replaceAll('\\', '/').indexOf('/public/assets/')
        if (i < 0 || !/\.(glb|gltf|ktx2)$/.test(file)) return
        server.ws.send({ type: 'custom', event: 'aethra:asset-changed', data: { path: file.slice(i + '/public/'.length) } })
      }
      server.watcher.on('change', onChange)
      server.watcher.on('add', onChange)
    },
  }
}

export default defineConfig({
  plugins: [react(), assetLiveReload()],
})
