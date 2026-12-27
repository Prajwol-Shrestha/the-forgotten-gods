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

/**
 * Fills %SITE_URL% in index.html (canonical, Open Graph, Twitter, JSON-LD). Link
 * previews need absolute image URLs. Set SITE_URL (e.g. https://aethra.example.com)
 * in the host's build settings; Vercel, Netlify and Cloudflare Pages URLs are picked up
 * automatically. Without one the tags fall back to relative paths, which most chat
 * apps ignore, so the build warns.
 */
function siteUrl(): Plugin {
  const env = process.env
  const raw =
    env.SITE_URL ??
    (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`) ??
    env.URL ?? // Netlify
    env.CF_PAGES_URL ??
    ''
  const url = raw.replace(/\/+$/, '')
  return {
    name: 'aethra-site-url',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', url),
    buildStart() {
      if (!url) this.warn('SITE_URL is not set: link previews (og:image) will use relative URLs. Set SITE_URL to the deployed address.')
    },
  }
}

export default defineConfig({
  plugins: [react(), assetLiveReload(), siteUrl()],
})
