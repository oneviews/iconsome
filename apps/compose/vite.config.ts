import type { Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDerivedRuntime } from '@iconsome/expression/derived-node'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { defineConfig } from 'vite'

const VIRTUAL_MODULE_ID = 'virtual:iconsome-sets'
const RESOLVED_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`
const LEXICON_MODULE_ID = 'virtual:iconsome-lexicon'
const RESOLVED_LEXICON_MODULE_ID = `\0${LEXICON_MODULE_ID}`
const DERIVED_MANIFEST_PATH = fileURLToPath(new URL('../../derived/registry.json', import.meta.url))
const SETS_DIRECTORY = fileURLToPath(new URL('../../sets', import.meta.url))

interface NamespaceAsset {
  prefix: string
  url: string
}

function collectNamespaceFiles(): Map<string, string> {
  const files = new Map<string, string>()
  if (existsSync(SETS_DIRECTORY)) {
    const entries = readdirSync(SETS_DIRECTORY, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      const file = join(SETS_DIRECTORY, entry.name, 'iconify.json')
      if (!existsSync(file))
        continue
      files.set(`icons/${entry.name}/iconify.json`, readFileSync(file, 'utf8'))
    }
  }
  const derived = loadDerivedRuntime(DERIVED_MANIFEST_PATH)
  if (derived)
    files.set(`icons/${derived.artifact.prefix}/iconify.json`, `${JSON.stringify(derived.artifact, null, 2)}\n`)
  return files
}

function namespaceAssets(files: ReadonlyMap<string, string>): NamespaceAsset[] {
  return [
    ...files.entries(),
  ]
    .filter(([url]) => url.endsWith('/iconify.json'))
    .map(([url, content]) => ({
      prefix: url.split('/')[1]!,
      url: `${url}?v=${createHash('sha256').update(content).digest('hex').slice(0, 12)}`,
    }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix))
}

/**
 * Exposes namespace metadata (`prefix` + asset URL) and serves/emits namespace JSON assets
 * so the compose app can lazily fetch full icon data instead of embedding it in the entry chunk.
 */
function setsPlugin(): Plugin {
  return {
    name: 'iconsome-sets',
    resolveId(id: string): string | undefined {
      return id === VIRTUAL_MODULE_ID
        ? RESOLVED_MODULE_ID
        : undefined
    },
    load(id: string): string | null {
      if (id !== RESOLVED_MODULE_ID)
        return null
      const assets = namespaceAssets(collectNamespaceFiles())
      return `export default ${JSON.stringify(assets)}`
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
        const content = collectNamespaceFiles().get(path)
        if (content === undefined) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end('Asset not found')
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(content)
      })
      server.watcher.add(SETS_DIRECTORY)
      server.watcher.add(DERIVED_MANIFEST_PATH)
      const handleChange = (file: string): void => {
        if (file !== DERIVED_MANIFEST_PATH && file !== SETS_DIRECTORY && !file.startsWith(`${SETS_DIRECTORY}/`))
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
      const files = collectNamespaceFiles()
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

function lexiconPlugin(): Plugin {
  return {
    name: 'iconsome-lexicon',
    resolveId(id: string): string | undefined {
      return id === LEXICON_MODULE_ID
        ? RESOLVED_LEXICON_MODULE_ID
        : undefined
    },
    load(id: string): string | null {
      if (id !== RESOLVED_LEXICON_MODULE_ID)
        return null
      const lexicons = loadSetsLexicons(SETS_DIRECTORY, { displayPath: 'sets' })
      const derived = loadDerivedRuntime(DERIVED_MANIFEST_PATH)
      if (derived?.lexicon)
        lexicons.push(derived.lexicon)
      return `export default ${JSON.stringify(lexicons)}`
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [
    setsPlugin(),
    lexiconPlugin(),
  ],
})
