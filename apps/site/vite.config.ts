import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import { buildSetsRoot } from '@iconsome/iconify'
import { defineConfig } from 'vite'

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
      return `export default ${JSON.stringify(previews)}`
    },
    configureServer(server): void {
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
  }
}

export default defineConfig({
  base: './',
  plugins: [
    previewPlugin(),
  ],
})
