import type { CreateNamespaceManifestOptions } from '@iconsome/iconify/namespace'
import type { PreviewNamespace } from '@iconsome/iconify/preview'
import type { IconifyJSON } from '@iconsome/iconify/schema'
import { createNamespaceManifest, validateIconifyData } from '@iconsome/iconify/namespace'
import { createPreviewNamespace } from '@iconsome/iconify/preview'
import { validatePrefixName } from '@iconsome/iconify/schema'

export const LOCAL_NAMESPACES_STORAGE_KEY = 'iconsome-namespaces-local-v1'
export const LOCAL_NAMESPACES_FORMAT = 'iconsome-namespaces'
export const LOCAL_NAMESPACES_FORMAT_VERSION = 1
export const LOCAL_MANAGED_PREFIXES = ['derived', 'local'] as const

export interface LocalNamespaceRecord {
  prefix: string
  manifest: IconifyJSON
  /** Optional icon SVG sources keyed by icon name (generated from canonical bodies when omitted). */
  sources?: Record<string, string>
  updatedAt?: string
}

export interface LocalNamespacesData {
  records: LocalNamespaceRecord[]
  previews: PreviewNamespace[]
}

export interface LocalNamespacesStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem?: (key: string) => void
}

export interface LoadLocalNamespacesOptions {
  /** Prefixes owned by built-in/derived sources; loaded local records colliding with these are skipped. */
  reservedPrefixes?: readonly string[]
}

export interface SaveLocalNamespacesResult {
  ok: boolean
  error?: string
}

export interface LocalNamespacePrefixValidationOptions {
  builtinPrefixes?: readonly string[]
  records?: readonly LocalNamespaceRecord[]
  currentPrefix?: string
}

/** Loads browser-local namespaces from localStorage, ignoring corrupted/invalid/conflicting records. */
export function loadLocalNamespaces(
  storage: LocalNamespacesStorage | null,
  options: LoadLocalNamespacesOptions = {},
): LocalNamespacesData {
  const empty: LocalNamespacesData = { records: [], previews: [] }
  if (!storage)
    return empty
  let parsed: unknown
  try {
    const raw = storage.getItem(LOCAL_NAMESPACES_STORAGE_KEY)
    if (!raw)
      return empty
    parsed = JSON.parse(raw)
  }
  catch {
    return empty
  }
  if (!isRecord(parsed) || parsed.format !== LOCAL_NAMESPACES_FORMAT || parsed.formatVersion !== LOCAL_NAMESPACES_FORMAT_VERSION)
    return empty
  if (!Array.isArray(parsed.namespaces))
    return empty
  const reserved = new Set([
    ...LOCAL_MANAGED_PREFIXES,
    ...(options.reservedPrefixes ?? []).map(prefix => prefix.toLowerCase()),
  ])
  const seen = new Set<string>()
  const records: LocalNamespaceRecord[] = []
  for (const item of parsed.namespaces) {
    if (!isRecord(item) || typeof item.prefix !== 'string')
      continue
    const prefix = item.prefix
    if (validatePrefixName(prefix).length > 0)
      continue
    const key = prefix.toLowerCase()
    if (reserved.has(key) || seen.has(key))
      continue
    if (!isRecord(item.manifest))
      continue
    const manifestInput = item.manifest
    const issues = validateIconifyData(manifestInput, { expectedPrefix: prefix, path: `${prefix}/iconify.json` })
      .filter(issue => !(issue.code === 'empty-icons' && isRecord(manifestInput.icons) && Object.keys(manifestInput.icons).length === 0))
    if (issues.length > 0)
      continue
    const manifest = manifestInput as unknown as IconifyJSON
    if (Object.keys(manifest.icons ?? {}).length === 0 && manifest.info === undefined) {
      // Empty drafts still need a valid info.name for standard export/preview.
      manifest.info = { name: prefix } as IconifyJSON['info']
    }
    try {
      createPreviewNamespace(manifest)
    }
    catch {
      continue
    }
    const record: LocalNamespaceRecord = {
      prefix,
      manifest,
      ...(isRecord(item.sources)
        ? {
            sources: stringRecord(item.sources),
          }
        : {}),
      ...(typeof item.updatedAt === 'string' && item.updatedAt !== ''
        ? { updatedAt: item.updatedAt }
        : {}),
    }
    seen.add(key)
    records.push(record)
  }
  records.sort((a, b) => compareStrings(a.prefix, b.prefix))
  return {
    records,
    previews: records.map(record => createPreviewNamespace(record.manifest)),
  }
}

/** Persists local namespaces; captures quota/security errors without throwing. */
export function saveLocalNamespaces(
  storage: LocalNamespacesStorage | null,
  records: readonly LocalNamespaceRecord[],
): SaveLocalNamespacesResult {
  if (!storage)
    return { ok: false, error: '当前浏览器不支持本地存储' }
  const sorted = [...records].sort((a, b) => compareStrings(a.prefix, b.prefix))
  for (const record of sorted) {
    const prefixErrors = validatePrefixName(record.prefix)
    if (prefixErrors.length > 0)
      return { ok: false, error: `prefix "${record.prefix}" 不合法：${prefixErrors[0]}` }
    if ((LOCAL_MANAGED_PREFIXES as readonly string[]).includes(record.prefix))
      return { ok: false, error: `prefix "${record.prefix}" 为系统保留，不能保存为本地命名空间` }
  }
  const payload = {
    format: LOCAL_NAMESPACES_FORMAT,
    formatVersion: LOCAL_NAMESPACES_FORMAT_VERSION,
    namespaces: sorted,
  }
  try {
    storage.setItem(LOCAL_NAMESPACES_STORAGE_KEY, `${JSON.stringify(payload, null, 2)}\n`)
    return { ok: true }
  }
  catch (error) {
    return {
      ok: false,
      error: `本地存储写入失败（可能超出容量限制）：${errorMessage(error)}`,
    }
  }
}

/** Validates a candidate local namespace prefix against managed/built-in/other local prefixes. */
export function validateLocalNamespacePrefix(
  prefix: string,
  options: LocalNamespacePrefixValidationOptions = {},
): string | null {
  const errors = validatePrefixName(prefix)
  if (errors.length > 0)
    return errors[0]!
  const key = prefix.toLowerCase()
  if ((LOCAL_MANAGED_PREFIXES as readonly string[]).some(managed => managed.toLowerCase() === key))
    return `prefix "${prefix}" 为系统保留（${LOCAL_MANAGED_PREFIXES.join(' / ')}），请使用其他 prefix`
  if ((options.builtinPrefixes ?? []).some(item => item.toLowerCase() === key))
    return `prefix "${prefix}" 已被内置或派生集合占用，请使用其他 prefix`
  if ((options.records ?? []).some(record => record.prefix !== options.currentPrefix && record.prefix.toLowerCase() === key))
    return `prefix "${prefix}" 已存在本地命名空间`
  return null
}

export function createLocalNamespaceRecord(options: CreateNamespaceManifestOptions): LocalNamespaceRecord {
  const manifest = createNamespaceManifest(options)
  return {
    prefix: options.prefix,
    manifest,
  }
}

export function upsertLocalNamespaceRecord(
  records: readonly LocalNamespaceRecord[],
  record: LocalNamespaceRecord,
): LocalNamespaceRecord[] {
  const next = records.filter(item => item.prefix !== record.prefix)
  next.push(record)
  return next.sort((a, b) => compareStrings(a.prefix, b.prefix))
}

export function removeLocalNamespaceRecord(
  records: readonly LocalNamespaceRecord[],
  prefix: string,
): LocalNamespaceRecord[] {
  return records.filter(item => item.prefix !== prefix)
}

export function previewsFromLocalRecords(records: readonly LocalNamespaceRecord[]): PreviewNamespace[] {
  return records.map(record => createPreviewNamespace(record.manifest))
}

export function sourcesForPrefixes(prefixes: readonly string[]): Record<string, 'local'> {
  const result: Record<string, 'local'> = {}
  for (const prefix of prefixes)
    result[prefix] = 'local'
  return result
}

function stringRecord(value: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string')
      result[key] = item
  }
  return result
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
