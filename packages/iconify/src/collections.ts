import type { IconifyInfo, IconifyJSON } from './schema.ts'

export type CollectionSource = 'builtin' | 'derived' | 'local'

export interface CollectionLicense {
  title: string
  spdx?: string
  url?: string
}

/** Icônes-style collection index entry derived from a canonical Iconify JSON artifact. */
export interface CollectionEntry {
  id: string
  prefix: string
  name: string
  version: string | null
  total: number
  iconCount: number
  aliasCount: number
  width: number
  height: number
  category: string | null
  tags: string[]
  palette: boolean | 'only' | null
  author: string[]
  license: CollectionLicense[]
  source?: CollectionSource
}

export interface CollectionsIndex {
  collections: CollectionEntry[]
}

export interface CreateCollectionEntryOptions {
  source?: CollectionSource
  width?: number
  height?: number
}

export function createCollectionEntry(artifact: IconifyJSON, options: CreateCollectionEntryOptions = {}): CollectionEntry {
  const info = artifact.info
  const iconCount = Object.keys(artifact.icons ?? {}).length
  const aliasCount = Object.keys(artifact.aliases ?? {}).length
  const entry: CollectionEntry = {
    id: artifact.prefix,
    prefix: artifact.prefix,
    name: info?.name ?? artifact.prefix,
    version: info?.version ?? null,
    total: iconCount + aliasCount,
    iconCount,
    aliasCount,
    width: options.width ?? artifact.width ?? 0,
    height: options.height ?? artifact.height ?? 0,
    category: info?.category?.trim() || null,
    tags: uniqueStrings((info?.tags ?? []).map(tag => tag.trim()).filter(Boolean)),
    palette: info?.palette ?? null,
    author: collectAuthors(info?.author),
    license: collectLicenses(info?.license),
  }
  if (options.source !== undefined)
    entry.source = options.source
  return entry
}

export function createCollectionsIndex(
  artifacts: readonly IconifyJSON[],
  options: { source?: CollectionSource } = {},
): CollectionsIndex {
  return {
    collections: artifacts.map(artifact => createCollectionEntry(artifact, options)),
  }
}

function collectAuthors(author: IconifyInfo['author']): string[] {
  if (!author)
    return []
  const list = Array.isArray(author)
    ? author
    : [author]
  return uniqueStrings(list.map(item => item?.name?.trim() ?? '').filter(Boolean))
}

function collectLicenses(license: unknown): CollectionLicense[] {
  if (!license)
    return []
  const list = Array.isArray(license)
    ? license
    : [license]
  const result: CollectionLicense[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null)
      continue
    const record = item as Record<string, unknown>
    if (typeof record.title !== 'string' || record.title.trim() === '')
      continue
    const entry: CollectionLicense = {
      title: record.title.trim(),
    }
    if (typeof record.spdx === 'string' && record.spdx.trim() !== '')
      entry.spdx = record.spdx.trim()
    if (typeof record.url === 'string' && record.url.trim() !== '')
      entry.url = record.url.trim()
    result.push(entry)
  }
  return result
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const key = value.toLowerCase()
    if (seen.has(key))
      continue
    seen.add(key)
    result.push(value)
  }
  return result
}
