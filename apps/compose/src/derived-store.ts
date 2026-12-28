import type { DerivedGlyphRecord, DerivedManifest } from '@iconsome/expression'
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

export interface LocalDerivedMergeOptions {
  overwrite?: boolean
}

export interface LocalDerivedMergeResult {
  registry: DerivedRegistry
  added: string[]
  updated: string[]
  conflicts: string[]
  unchanged: string[]
}

/** Parses and validates a `local`-prefix derived glyph manifest for import. */
export function parseLocalDerivedManifest(input: string | unknown): DerivedRegistry {
  let data: unknown
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input)
    }
    catch {
      throw new Error('派生字清单不是合法的 JSON 文件')
    }
  }
  else {
    data = input
  }
  const registry = DerivedRegistry.fromManifest(data)
  if (registry.prefix !== LOCAL_DERIVED_PREFIX)
    throw new Error(`仅支持导入 local 前缀的派生字清单（当前 prefix 为 "${registry.prefix}"）`)
  return registry
}

/** Merges incoming derived glyphs into the current local registry without overwriting conflicts by default. */
export function mergeLocalDerivedRegistries(
  current: DerivedRegistry,
  incoming: DerivedRegistry,
  options: LocalDerivedMergeOptions = {},
): LocalDerivedMergeResult {
  const added: string[] = []
  const updated: string[] = []
  const conflicts: string[] = []
  const unchanged: string[] = []
  const manifest = current.toManifest()
  const glyphs = { ...manifest.glyphs }
  for (const name of incoming.names()) {
    const record = incoming.record(name)!
    const existing = glyphs[name]
    if (!existing) {
      glyphs[name] = record
      added.push(name)
      continue
    }
    if (localDerivedRecordSignature(existing) === localDerivedRecordSignature(record)) {
      unchanged.push(name)
      continue
    }
    if (options.overwrite === true) {
      glyphs[name] = record
      updated.push(name)
    }
    else {
      conflicts.push(name)
    }
  }
  if (added.length === 0 && updated.length === 0) {
    return {
      registry: current,
      added,
      updated,
      conflicts,
      unchanged,
    }
  }
  return {
    registry: DerivedRegistry.fromManifest({ ...manifest, glyphs }),
    added,
    updated,
    conflicts,
    unchanged,
  }
}

function localDerivedRecordSignature(record: DerivedGlyphRecord): string {
  return JSON.stringify({
    expression: record.expression,
    body: record.body,
    width: record.width,
    height: record.height,
    semantics: record.semantics ?? null,
  })
}
