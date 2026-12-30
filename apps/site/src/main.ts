import type { IconifyJSON } from '@iconsome/iconify/schema'
import { createPreviewNamespace } from '@iconsome/iconify/preview'
import previews, { assetVersions, derived as builtDerived, lexicons } from 'virtual:iconsome-preview'
import { mountSiteApp } from './app.ts'
import { buildNamespaceAssetPath, buildVersionedAssetPath, resolveSiteAssetUrl } from './assets.ts'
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

async function loadNamespace(prefix: string) {
  const path = buildNamespaceAssetPath(prefix)
  const url = resolveSiteAssetUrl(window.location.href, buildVersionedAssetPath(path, assetVersions[path]))
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok)
    throw new Error(`加载命名空间 ${prefix} 失败（HTTP ${response.status}）`)
  const artifact = await response.json() as IconifyJSON
  return createPreviewNamespace(artifact)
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
  loadNamespace,
  assetVersions,
})
