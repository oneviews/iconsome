import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import { buildSetsRoot } from '@iconsome/iconify'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { defineConfig } from 'vite'
import { buildIconAssetPath, buildNamespaceAssetPath } from './src/assets.ts'

const VIRTUAL_MODULE_ID = 'virtual:iconsome-preview'
const RESOLVED_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`

/**
 * Builds preview data from `sets/<prefix>/iconify.json` at dev/build time and exposes it as
 * `import previews from 'virtual:iconsome-preview'`. Watching `sets/` triggers a full reload.
 */
function previewPlugin(): Plugin {
  const setsDirectory = fileURLToPath(new URL('../../sets', import.meta.url))
  return {
    name: 'iconsome-preview',
    resolveId(id: string): string | undefined {
      return id === VIRTUAL_MODULE_ID
        ? RESOLVED_MODULE_ID
        : undefined
    },
    load(id: string): string | null {
      if (id !== RESOLVED_MODULE_ID)
        return null
      const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
      const previews = built.map(item => item.preview)
      const lexicons = loadSetsLexicons(setsDirectory, { displayPath: 'sets' })
      return `export const previews = ${JSON.stringify(previews)}\nexport const lexicons = ${JSON.stringify(lexicons)}\nexport default previews`
    },
    configureServer(server): void {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url?.split('?')[0] ?? ''
        if (!rawUrl.startsWith('/icons/')) {
          next()
          return
        }
        let path: string
        try {
          path = decodeURIComponent(rawUrl).replace(/^\/+/, '')
        }
        catch {
          next()
          return
        }
        if (path.includes('..')) {
          next()
          return
        }
        try {
          const files = buildAssetFiles(setsDirectory)
          const content = files.get(path)
          if (content === undefined) {
            res.statusCode = 404
            res.setHeader('Content-Type', 'text/plain; charset=utf-8')
            res.end('Asset not found')
            return
          }
          res.statusCode = 200
          res.setHeader('Content-Type', path.endsWith('.json')
            ? 'application/json; charset=utf-8'
            : 'image/svg+xml; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(content)
        }
        catch (error) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(String(error))
        }
      })
      server.watcher.add(setsDirectory)
      const handleChange = (file: string): void => {
        if (file !== setsDirectory && !file.startsWith(`${setsDirectory}/`))
          return
        const module = server.moduleGraph.getModuleById(RESOLVED_MODULE_ID)
        if (module)
          server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', handleChange)
      server.watcher.on('change', handleChange)
      server.watcher.on('unlink', handleChange)
      server.watcher.on('addDir', handleChange)
      server.watcher.on('unlinkDir', handleChange)
    },
    generateBundle() {
      const files = buildAssetFiles(setsDirectory)
      for (const [fileName, source] of files) {
        this.emitFile({
          type: 'asset',
          fileName,
          source,
        })
      }
    },
  }
}

function buildAssetFiles(setsDirectory: string): Map<string, string> {
  const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
  const files = new Map<string, string>()
  for (const item of built) {
    files.set(buildNamespaceAssetPath(item.prefix), item.iconifyJson)
    const iconsByName = new Map(item.preview.icons.map(icon => [icon.name, icon]))
    for (const icon of item.preview.icons)
      files.set(buildIconAssetPath(item.prefix, icon.name), `${icon.svg}\n`)
    for (const alias of item.preview.aliases) {
      const parent = iconsByName.get(alias.parent)
      if (parent)
        files.set(buildIconAssetPath(item.prefix, alias.name), `${parent.svg}\n`)
    }
  }
  return files
}

export default defineConfig({
  base: './',
  plugins: [
    previewPlugin(),
  ],
})
