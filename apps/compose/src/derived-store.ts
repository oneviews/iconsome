import type { DerivedManifest } from '@iconsome/expression'
import type { IconifyJSON } from '@iconsome/iconify/schema'
import { DEFAULT_DERIVED_PREFIX, DerivedRegistry } from '@iconsome/expression'

export const LOCAL_DERIVED_STORAGE_KEY = 'iconsome-derived-local-v1'
export const LOCAL_DERIVED_PREFIX = 'local'
export const LOCAL_DERIVED_MANIFEST_FILE_NAME = 'local-derived.json'
export const LOCAL_DERIVED_NAMESPACE_FILE_NAME = 'local.iconify.json'

export interface DerivedStorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

/** Loads localStorage-backed derived glyphs written by compose (prefix defaults to `local`). */
export function loadLocalDerivedRegistry(storage: DerivedStorageLike | null): DerivedRegistry {
  if (!storage)
    return new DerivedRegistry(LOCAL_DERIVED_PREFIX)
  let raw: string | null
  try {
    raw = storage.getItem(LOCAL_DERIVED_STORAGE_KEY)
  }
  catch {
    return new DerivedRegistry(LOCAL_DERIVED_PREFIX)
  }
  if (!raw)
    return new DerivedRegistry(LOCAL_DERIVED_PREFIX)
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  }
  catch {
    return new DerivedRegistry(LOCAL_DERIVED_PREFIX)
  }
  return DerivedRegistry.fromManifest(parsed)
}

export function saveLocalDerivedRegistry(storage: DerivedStorageLike | null, registry: DerivedRegistry): boolean {
  if (!storage)
    return false
  const manifest: DerivedManifest = registry.toManifest()
  try {
    storage.setItem(LOCAL_DERIVED_STORAGE_KEY, JSON.stringify(manifest))
    return true
  }
  catch {
    return false
  }
}

/** Builds a standard Iconify namespace artifact for local derived glyphs, or null when empty. */
export function buildLocalDerivedArtifact(registry: DerivedRegistry): IconifyJSON | null {
  if (registry.size === 0)
    return null
  return registry.toIconifyJSON({
    prefix: registry.prefix || LOCAL_DERIVED_PREFIX,
    name: '本地派生字',
    category: 'local',
    tags: ['derived', 'local'],
  })
}

export function mergeLocalDerivedNamespaces(baseNamespaces: readonly IconifyJSON[], artifact: IconifyJSON | null): IconifyJSON[] {
  if (!artifact)
    return [...baseNamespaces]
  if (baseNamespaces.some(namespace => namespace.prefix === artifact.prefix))
    throw new Error(`命名空间 "${artifact.prefix}" 已存在，无法载入本地派生字`)
  return [...baseNamespaces, artifact]
}

/** Serializes local derived glyphs as a committable `iconsome-derived` v1 manifest file. */
export function serializeLocalDerivedManifest(registry: DerivedRegistry): string {
  if (registry.size === 0)
    throw new Error('local 命名空间暂无派生字，无法导出清单')
  return `${JSON.stringify(registry.toManifest(), null, 2)}\n`
}

/** Serializes local derived glyphs as a standard Iconify namespace (`iconify.json`) file. */
export function serializeLocalDerivedNamespace(registry: DerivedRegistry): string {
  const artifact = buildLocalDerivedArtifact(registry)
  if (!artifact)
    throw new Error('local 命名空间暂无派生字，无法导出命名空间')
  return `${JSON.stringify(artifact, null, 2)}\n`
}

export type { DerivedRegistry }
export { DEFAULT_DERIVED_PREFIX }
