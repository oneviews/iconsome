import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { ReferenceSnapshot } from '@iconsome/weave'
import type { DerivedDependency, DerivedDriftReport, DerivedManifest } from './derived.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createPreviewNamespace } from '@iconsome/iconify'
import { NamespaceRegistry } from '@iconsome/weave'
import { DEFAULT_DERIVED_PREFIX, DerivedGlyphError, DerivedRegistry } from './derived.ts'

export interface LoadDerivedRegistryOptions {
  prefix?: string
  allowMissing?: boolean
}

export interface DerivedRuntimeMetadata {
  expression: string
  references: ReferenceSnapshot[]
  dependencies: DerivedDependency[]
  stale: boolean
  drift: DerivedDriftReport
}

export interface DerivedNamespaceRuntimeOptions {
  baseNamespaces?: readonly IconifyJSON[]
  baseLexicons?: readonly NamespaceLexicon[]
  name?: string
  category?: string
  tags?: string[]
}

export interface DerivedNamespaceRuntime {
  manifest: DerivedManifest
  registry: DerivedRegistry
  artifact: IconifyJSON
  preview: ReturnType<typeof createPreviewNamespace>
  lexicon: NamespaceLexicon | null
  metadata: Record<string, DerivedRuntimeMetadata>
}

/** Reads and validates a derived manifest file; missing files return an empty registry when allowed. */
export function loadDerivedRegistryFile(filePath: string, options: LoadDerivedRegistryOptions = {}): DerivedRegistry {
  const resolved = resolve(filePath)
  if (!existsSync(resolved)) {
    if (options.allowMissing === false)
      throw new DerivedGlyphError('not-found', `派生字清单不存在：${resolved}`)
    return new DerivedRegistry(options.prefix ?? DEFAULT_DERIVED_PREFIX)
  }
  let data: unknown
  try {
    data = JSON.parse(readFileSync(resolved, 'utf8'))
  }
  catch (error) {
    throw new DerivedGlyphError('invalid-manifest', `无法解析派生字清单 JSON：${error instanceof Error
      ? error.message
      : String(error)}`)
  }
  return DerivedRegistry.fromManifest(data)
}

/** Writes a derived registry manifest deterministically to disk. */
export function writeDerivedRegistryFile(filePath: string, registry: DerivedRegistry): DerivedManifest {
  const manifest = registry.toManifest()
  const resolved = resolve(filePath)
  mkdirSync(dirname(resolved), { recursive: true })
  writeFileSync(resolved, `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
}

/**
 * Loads a derived namespace runtime (artifact, preview, lexicon, drift metadata) for site/compose builds.
 * Returns null when the manifest file does not exist.
 */
export function loadDerivedRuntime(
  filePath: string,
  options: DerivedNamespaceRuntimeOptions = {},
): DerivedNamespaceRuntime | null {
  const resolved = resolve(filePath)
  if (!existsSync(resolved))
    return null
  const registry = loadDerivedRegistryFile(resolved)
  const artifact = registry.toIconifyJSON({
    ...(options.name === undefined
      ? {}
      : { name: options.name }),
    ...(options.category === undefined
      ? {}
      : { category: options.category }),
    ...(options.tags === undefined
      ? {}
      : { tags: options.tags }),
  })
  const preview = createPreviewNamespace(artifact)
  const lexicon = registry.toLexicon()
  const metadata: Record<string, DerivedRuntimeMetadata> = {}
  const baseRegistry = options.baseNamespaces
    ? new NamespaceRegistry(options.baseNamespaces)
    : null
  for (const record of registry.list()) {
    const drift = baseRegistry
      ? registry.drift(record.reference, {
          registry: baseRegistry,
          lexicons: options.baseLexicons,
          derived: registry,
        })
      : {
          reference: record.reference,
          stale: false,
          base: [],
          derived: [],
          errors: [],
        }
    metadata[record.reference] = {
      expression: record.expression,
      references: record.references.map(reference => ({ ...reference })),
      dependencies: record.dependencies.map(dependency => ({ ...dependency })),
      stale: drift.stale,
      drift,
    }
  }
  return {
    manifest: registry.toManifest(),
    registry,
    artifact,
    preview,
    lexicon,
    metadata,
  }
}
