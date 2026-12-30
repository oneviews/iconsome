import type { DerivedRuntimeMetadata } from '@iconsome/expression/derived-node'
import type { NamespaceOptimizationMetrics, PreviewNamespace } from '@iconsome/iconify'
import type { RelationKeywordMetadata } from '@iconsome/iconify/relation-types'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDerivedRuntime } from '@iconsome/expression/derived-node'
import { buildSetsRoot, createCollectionEntry, DEFAULT_NAMESPACE_BUDGET, normalizedIconToSvg, optimizeIconArtifact, resolveNamespaceBudget } from '@iconsome/iconify'
import { buildRelationIndex } from '@iconsome/iconify/relation-descriptor'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { defineConfig } from 'vite'
import { buildCollectionAssetPath, buildIconAssetPath, buildNamespaceAssetPath, buildRelationAssetPath } from './src/assets.ts'
import { parseCollectionMetadata } from './src/collection-metadata.ts'
import { createSiteMetadataPreview } from './src/site-data.ts'

const VIRTUAL_MODULE_ID = 'virtual:iconsome-preview'
const RESOLVED_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`
const METRICS_ASSET_PATH = 'icons/metrics.json'
const DERIVED_MANIFEST_PATH = fileURLToPath(new URL('../../derived/registry.json', import.meta.url))

interface OptimizedSets {
  previews: PreviewNamespace[]
  lexicons: NamespaceLexicon[]
  derived: Record<string, DerivedRuntimeMetadata>
  files: Map<string, string>
}

/**
 * Builds preview data from `sets/<prefix>/iconify.json` at dev/build time and exposes it as
 * `import previews from 'virtual:iconsome-preview'`. Watching `sets/` triggers a full reload.
 * Delivery assets use optimized path data and enforce compression budgets.
 */
function previewPlugin(): Plugin {
  const setsDirectory = fileURLToPath(new URL('../../sets', import.meta.url))
  let cached: OptimizedSets | null = null
  const getOptimized = (): OptimizedSets => {
    cached ??= buildOptimizedSets(setsDirectory)
    return cached
  }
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
      const optimized = getOptimized()
      const previews = optimized.previews.map(preview => createSiteMetadataPreview(preview))
      const assetVersions = Object.fromEntries([
        ...optimized.files.entries(),
      ]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([path, content]) => [
          path,
          createHash('sha256').update(content).digest('hex').slice(0, 12),
        ]))
      return `export const previews = ${JSON.stringify(previews)}\nexport const lexicons = ${JSON.stringify(optimized.lexicons)}\nexport const derived = ${JSON.stringify(optimized.derived)}\nexport const assetVersions = ${JSON.stringify(assetVersions)}\nexport default previews`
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
          const files = getOptimized().files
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
      server.watcher.add(DERIVED_MANIFEST_PATH)
      const handleChange = (file: string): void => {
        if (file !== DERIVED_MANIFEST_PATH && file !== setsDirectory && !file.startsWith(`${setsDirectory}/`))
          return
        cached = null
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
      const files = getOptimized().files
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

function loadRelationMetadata(setsDirectory: string, prefix: string): RelationKeywordMetadata | null {
  const file = join(setsDirectory, prefix, 'relations.json')
  if (!existsSync(file))
    return null
  let data: unknown
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  }
  catch (error) {
    throw new Error(`无法解析 sets/${prefix}/relations.json：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== 'iconsome-relation-metadata')
    throw new Error(`sets/${prefix}/relations.json 格式无效`)
  const metadata = data as RelationKeywordMetadata
  if (metadata.prefix !== prefix)
    throw new Error(`sets/${prefix}/relations.json 的 prefix 与目录不一致`)
  if (typeof metadata.keywords !== 'object' || metadata.keywords === null || Array.isArray(metadata.keywords))
    throw new Error(`sets/${prefix}/relations.json 缺少 keywords 映射`)
  return metadata
}

function loadCollectionMetadata(setsDirectory: string, prefix: string): ReturnType<typeof parseCollectionMetadata> {
  const file = join(setsDirectory, prefix, 'collection.json')
  if (!existsSync(file))
    return null
  let data: unknown
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  }
  catch (error) {
    throw new Error(`无法解析 sets/${prefix}/collection.json：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  const metadata = parseCollectionMetadata(data, prefix)
  if (!metadata)
    throw new Error(`sets/${prefix}/collection.json 格式无效`)
  return metadata
}

function buildOptimizedSets(setsDirectory: string): OptimizedSets {
  const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
  const baseNamespaces = built.map(item => item.artifact)
  const baseLexicons = loadSetsLexicons(setsDirectory, { displayPath: 'sets' })
  const derivedRuntime = loadDerivedRuntime(DERIVED_MANIFEST_PATH, {
    baseNamespaces,
    baseLexicons,
    name: 'Derived glyphs',
    category: 'derived',
    tags: ['derived'],
  })
  const lexicons = derivedRuntime?.lexicon
    ? [...baseLexicons, derivedRuntime.lexicon]
    : baseLexicons
  const sources = [
    ...built.map(item => ({
      prefix: item.prefix,
      artifact: item.artifact,
      preview: item.preview,
      source: 'builtin' as const,
    })),
    ...(derivedRuntime
      ? [
          {
            prefix: derivedRuntime.artifact.prefix,
            artifact: derivedRuntime.artifact,
            preview: derivedRuntime.preview,
            source: 'derived' as const,
          },
        ]
      : []),
  ]
  const files = new Map<string, string>()
  const namespacesMetrics: Array<{ prefix: string, metrics: NamespaceOptimizationMetrics }> = []
  const previews: PreviewNamespace[] = []
  for (const item of sources) {
    const optimized = optimizeIconArtifact(item.artifact, {
      budget: resolveNamespaceBudget(Object.keys(item.artifact.icons).length + Object.keys(item.artifact.aliases ?? {}).length),
    })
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
    const relationMetadata = loadRelationMetadata(setsDirectory, item.prefix)
    const relationIndex = buildRelationIndex(item.prefix, preview, relationMetadata)
    files.set(buildRelationAssetPath(item.prefix), `${JSON.stringify(relationIndex)}\n`)
    const collectionMetadata = loadCollectionMetadata(setsDirectory, item.prefix)
    if (collectionMetadata) {
      preview.hasCollectionMetadata = true
      files.set(buildCollectionAssetPath(item.prefix), `${JSON.stringify(collectionMetadata)}\n`)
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
  const collections = sources.map(item => createCollectionEntry(item.artifact, {
    source: item.source,
    width: item.preview.width,
    height: item.preview.height,
  }))
  files.set('icons/collections.json', `${JSON.stringify({ collections }, null, 2)}\n`)
  files.set(METRICS_ASSET_PATH, `${JSON.stringify({
    generator: '@iconsome/site build (optimized delivery assets)',
    boundaries: DEFAULT_NAMESPACE_BUDGET,
    valid: true,
    totals,
    namespaces: namespacesMetrics,
    violations: [],
  }, null, 2)}\n`)
  return {
    previews,
    lexicons,
    derived: derivedRuntime?.metadata ?? {},
    files,
  }
}

export default defineConfig({
  base: './',
  plugins: [
    previewPlugin(),
  ],
})
