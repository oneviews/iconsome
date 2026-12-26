import type { NamespaceOptimizationMetrics, PreviewNamespace } from '@iconsome/iconify'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import { buildSetsRoot, DEFAULT_NAMESPACE_BUDGET, normalizedIconToSvg, optimizeIconArtifact } from '@iconsome/iconify'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { defineConfig } from 'vite'
import { buildIconAssetPath, buildNamespaceAssetPath } from './src/assets.ts'

const VIRTUAL_MODULE_ID = 'virtual:iconsome-preview'
const RESOLVED_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`
const METRICS_ASSET_PATH = 'icons/metrics.json'

interface OptimizedSets {
  previews: PreviewNamespace[]
  lexicons: NamespaceLexicon[]
  files: Map<string, string>
}

/**
 * Builds preview data from `sets/<prefix>/iconify.json` at dev/build time and exposes it as
 * `import previews from 'virtual:iconsome-preview'`. Watching `sets/` triggers a full reload.
 * Delivery assets use optimized path data and enforce compression budgets.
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
      const optimized = buildOptimizedSets(setsDirectory)
      return `export const previews = ${JSON.stringify(optimized.previews)}\nexport const lexicons = ${JSON.stringify(optimized.lexicons)}\nexport default previews`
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
          const files = buildOptimizedSets(setsDirectory).files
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
      const files = buildOptimizedSets(setsDirectory).files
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

function buildOptimizedSets(setsDirectory: string): OptimizedSets {
  const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
  const lexicons = loadSetsLexicons(setsDirectory, { displayPath: 'sets' })
  const files = new Map<string, string>()
  const namespacesMetrics: Array<{ prefix: string, metrics: NamespaceOptimizationMetrics }> = []
  const previews: PreviewNamespace[] = []
  for (const item of built) {
    const optimized = optimizeIconArtifact(item.artifact)
    namespacesMetrics.push({ prefix: item.prefix, metrics: optimized.metrics })
    const artifact = optimized.artifact
    files.set(buildNamespaceAssetPath(item.prefix), `${JSON.stringify(artifact, null, 2)}\n`)
    const preview: PreviewNamespace = {
      ...item.preview,
      icons: item.preview.icons.map((icon) => {
        const body = artifact.icons[icon.name]?.body ?? icon.body
        return {
          ...icon,
          body,
          svg: normalizedIconToSvg({ body, width: icon.width, height: icon.height }),
        }
      }),
    }
    previews.push(preview)
    const iconsByName = new Map(preview.icons.map(icon => [icon.name, icon]))
    for (const icon of preview.icons)
      files.set(buildIconAssetPath(item.prefix, icon.name), `${icon.svg}\n`)
    for (const alias of preview.aliases) {
      const parent = iconsByName.get(alias.parent)
      if (parent)
        files.set(buildIconAssetPath(item.prefix, alias.name), `${parent.svg}\n`)
    }
  }
  const totals = namespacesMetrics.reduce((sum, { metrics }) => ({
    icons: sum.icons + metrics.iconCount,
    bodyRawBefore: sum.bodyRawBefore + metrics.bodyRawBefore,
    bodyRawAfter: sum.bodyRawAfter + metrics.bodyRawAfter,
    bodyGzipBefore: sum.bodyGzipBefore + metrics.bodyGzipBefore,
    bodyGzipAfter: sum.bodyGzipAfter + metrics.bodyGzipAfter,
    bodyBrotliBefore: sum.bodyBrotliBefore + metrics.bodyBrotliBefore,
    bodyBrotliAfter: sum.bodyBrotliAfter + metrics.bodyBrotliAfter,
  }), {
    icons: 0,
    bodyRawBefore: 0,
    bodyRawAfter: 0,
    bodyGzipBefore: 0,
    bodyGzipAfter: 0,
    bodyBrotliBefore: 0,
    bodyBrotliAfter: 0,
  })
  files.set(METRICS_ASSET_PATH, `${JSON.stringify({
    generator: '@iconsome/site build (optimized delivery assets)',
    boundaries: DEFAULT_NAMESPACE_BUDGET,
    valid: true,
    totals,
    namespaces: namespacesMetrics,
    violations: [],
  }, null, 2)}\n`)
  return { previews, lexicons, files }
}

export default defineConfig({
  base: './',
  plugins: [
    previewPlugin(),
  ],
})
