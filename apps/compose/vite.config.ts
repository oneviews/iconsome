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

/**
 * Exposes `sets/<prefix>/iconify.json` data to the browser app as a virtual module:
 * `import namespaces from 'virtual:iconsome-sets'`.
 */
function setsPlugin(): { name: string, resolveId: (id: string) => string | undefined, load: (id: string) => string | null } {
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
      const setsDirectory = fileURLToPath(new URL('../../sets', import.meta.url))
      const namespaces: unknown[] = []
      if (existsSync(setsDirectory)) {
        const entries = readdirSync(setsDirectory, { withFileTypes: true })
          .filter(entry => entry.isDirectory())
          .sort((a, b) => a.name.localeCompare(b.name))
        for (const entry of entries) {
          const file = join(setsDirectory, entry.name, 'iconify.json')
          if (!existsSync(file))
            continue
          namespaces.push(JSON.parse(readFileSync(file, 'utf8')))
        }
      }
      const derived = loadDerivedRuntime(DERIVED_MANIFEST_PATH)
      if (derived)
        namespaces.push(derived.artifact)
      return `export default ${JSON.stringify(namespaces)}`
    },
  }
}

function lexiconPlugin(): { name: string, resolveId: (id: string) => string | undefined, load: (id: string) => string | null } {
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
      const setsDirectory = fileURLToPath(new URL('../../sets', import.meta.url))
      const lexicons = loadSetsLexicons(setsDirectory, { displayPath: 'sets' })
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
