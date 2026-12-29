import previews, { derived as builtDerived, lexicons } from 'virtual:iconsome-preview'
import { mountSiteApp } from './app.ts'
import { loadLocalDerived } from './local-derived.ts'
import { loadLocalNamespaces } from './local-namespaces.ts'
import '@iconsome/ui/styles.css'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')

function readStorage(): Storage | null {
  try {
    return window.localStorage
  }
  catch {
    return null
  }
}

const storage = readStorage()
const localDerived = loadLocalDerived(storage)
const localNamespaces = loadLocalNamespaces(storage, {
  reservedPrefixes: [
    ...previews.map(preview => preview.prefix),
    ...localDerived.previews.map(preview => preview.prefix),
  ],
})
const sources: Record<string, 'local'> = {}
for (const preview of localDerived.previews)
  sources[preview.prefix] = 'local'
mountSiteApp(root, {
  namespaces: [
    ...previews,
    ...localDerived.previews,
  ],
  lexicons: [
    ...lexicons,
    ...localDerived.lexicons,
  ],
  derived: {
    ...builtDerived,
    ...localDerived.derived,
  },
  sources,
  localRecords: localNamespaces.records,
  storage,
})
