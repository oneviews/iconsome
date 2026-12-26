import type { PreviewIcon, PreviewNamespace } from '@iconsome/iconify'
import type { NamespaceLexicon } from '@iconsome/lexicon'
import type { SiteDerivedGlyph } from './site-data.ts'

export const LOCAL_DERIVED_STORAGE_KEY = 'iconsome-derived-local-v1'

export interface LocalDerivedStorage {
  getItem: (key: string) => string | null
}

export interface LocalDerivedData {
  previews: PreviewNamespace[]
  lexicons: NamespaceLexicon[]
  derived: Record<string, SiteDerivedGlyph>
}

/** Loads locally saved derived glyphs (same-origin localStorage written by compose) as site previews. */
export function loadLocalDerived(storage: LocalDerivedStorage | null): LocalDerivedData {
  const empty: LocalDerivedData = {
    previews: [],
    lexicons: [],
    derived: {},
  }
  if (!storage)
    return empty
  let parsed: unknown
  try {
    const raw = storage.getItem(LOCAL_DERIVED_STORAGE_KEY)
    if (!raw)
      return empty
    parsed = JSON.parse(raw)
  }
  catch {
    return empty
  }
  if (!isRecord(parsed) || parsed.format !== 'iconsome-derived' || parsed.formatVersion !== 1)
    return empty
  if (typeof parsed.prefix !== 'string' || !isRecord(parsed.glyphs))
    return empty
  const prefix = parsed.prefix
  const names = Object.keys(parsed.glyphs).sort(compareStrings)
  const icons: PreviewIcon[] = []
  const lexiconsGlyphs: NamespaceLexicon['glyphs'] = {}
  const derived: Record<string, SiteDerivedGlyph> = {}
  for (const name of names) {
    const record = parsed.glyphs[name]
    if (!isRecord(record))
      continue
    const body = record.body
    const svg = record.svg
    if (typeof body !== 'string' || typeof svg !== 'string')
      continue
    const width = readDimension(record.width)
    const height = readDimension(record.height)
    const reference = `${prefix}:${name}`
    const expression = typeof record.expression === 'string' && record.expression.trim() !== ''
      ? record.expression
      : reference
    icons.push({
      name,
      body,
      width,
      height,
      svg,
      hidden: false,
    })
    if (isRecord(record.semantics))
      lexiconsGlyphs[name] = record.semantics as unknown as NamespaceLexicon['glyphs'][string]
    derived[reference] = {
      expression,
      references: parseReferences(record.references),
      dependencies: parseDependencies(record.dependencies),
      stale: false,
      local: true,
    }
  }
  if (icons.length === 0)
    return empty
  const baseWidth = icons[0]!.width
  const baseHeight = icons[0]!.height
  const version = typeof parsed.version === 'string' && parsed.version !== ''
    ? parsed.version
    : '0.1.0'
  const preview: PreviewNamespace = {
    prefix,
    name: '本地派生字',
    version,
    total: icons.length,
    width: baseWidth,
    height: baseHeight,
    info: {
      name: '本地派生字',
      total: icons.length,
      version,
      category: 'local',
      tags: ['derived', 'local'],
    },
    icons,
    aliases: [],
  }
  const lexicons: NamespaceLexicon[] = Object.keys(lexiconsGlyphs).length > 0
    ? [
        {
          prefix,
          version,
          glyphs: lexiconsGlyphs,
        },
      ]
    : []
  return {
    previews: [preview],
    lexicons,
    derived,
  }
}

function parseReferences(value: unknown): SiteDerivedGlyph['references'] {
  if (!Array.isArray(value))
    return []
  const references: SiteDerivedGlyph['references'] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.reference !== 'string')
      continue
    references.push({
      reference: item.reference,
      canonicalName: typeof item.canonicalName === 'string'
        ? item.canonicalName
        : item.reference.split(':')[1] ?? item.reference,
      namespaceVersion: typeof item.namespaceVersion === 'string'
        ? item.namespaceVersion
        : null,
      width: readDimension(item.width),
      height: readDimension(item.height),
    })
  }
  return references
}

function parseDependencies(value: unknown): SiteDerivedGlyph['dependencies'] {
  if (!Array.isArray(value))
    return []
  const dependencies: SiteDerivedGlyph['dependencies'] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.reference !== 'string')
      continue
    dependencies.push({
      reference: item.reference,
      kind: item.kind === 'derived'
        ? 'derived'
        : 'base',
      version: typeof item.version === 'string'
        ? item.version
        : null,
    })
  }
  return dependencies
}

function readDimension(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 24
}

function compareStrings(a: string, b: string): number {
  return a === b
    ? 0
    : a < b
      ? -1
      : 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
