import type { NamespaceEntryPatch } from './namespace.ts'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { getRootElement, parseSvg, scaleMatrix, serializeSvg, transformCanonicalPathData } from '@iconsome/svg'
import { buildNamespace, IconifyBuildError } from './build.ts'
import { IconifyContributeError } from './contribute.ts'
import { parseNamespaceJson, serializeNamespaceJson, updateNamespaceEntry } from './namespace.ts'
import { normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
import { ICONIFY_JSON_FILENAME, validateIconName, validatePrefixName } from './schema.ts'

export interface EditNamespaceEntryOptions {
  prefix: string
  name: string
  setsRoot: string
  patch: NamespaceEntryPatch
  derivedManifestPath?: string
  updateDerived?: boolean
  dryRun?: boolean
}

export interface EditNamespaceEntryResult {
  prefix: string
  previousName: string
  name: string
  kind: 'icon' | 'alias'
  changes: string[]
  updatedAliases: string[]
  dryRun: boolean
  directory: string
  version: string | null
  iconCount: number
  aliasCount: number
  updatedDerived: boolean
  updatedLexicons: string[]
  lexiconUpdated: boolean
}

interface FileRewrite {
  path: string
  before: string
  after: string
}

/** Edits icon/alias metadata or renames an entry, guarding derived/lexicon references on rename. */
export function editNamespaceEntry(options: EditNamespaceEntryOptions): EditNamespaceEntryResult {
  const prefix = validatePrefix(options.prefix)
  const nameErrors = validateIconName(options.name)
  if (nameErrors.length > 0)
    throw new IconifyContributeError('invalid-icon-name', `名称 "${options.name}" 不合法：${nameErrors[0]}`, options.name)
  if (options.patch.rename !== undefined) {
    const renameErrors = validateIconName(options.patch.rename)
    if (renameErrors.length > 0)
      throw new IconifyContributeError('invalid-icon-name', `目标名称 "${options.patch.rename}" 不合法：${renameErrors[0]}`, options.patch.rename)
  }
  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, prefix)
  const manifestPath = join(directory, ICONIFY_JSON_FILENAME)
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${prefix}（${directory}）`, directory)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)

  const rename = options.patch.rename
  const oldRef = `${prefix}:${options.name}`
  const newName = rename !== undefined && rename !== options.name
    ? rename
    : options.name
  const newRef = `${prefix}:${newName}`
  const renaming = newName !== options.name

  const derivedPath = resolveDerivedManifestPath(setsRoot, options.derivedManifestPath)
  const derivedReferences = renaming
    ? scanExactReferences(derivedPath, oldRef)
    : []
  const externalLexicons = renaming
    ? scanExternalLexicons(setsRoot, prefix, oldRef)
    : []
  const lexiconReferences = externalLexicons.flatMap(dep => dep.references)
  if (renaming && (derivedReferences.length > 0 || lexiconReferences.length > 0) && !options.updateDerived) {
    const details = [
      derivedReferences.length > 0
        ? `derived 清单引用：${derivedReferences.join(', ')}`
        : '',
      lexiconReferences.length > 0
        ? `lexicon 引用：${lexiconReferences.join(', ')}`
        : '',
    ].filter(Boolean).join('；')
    throw new IconifyContributeError(
      'dependency-conflict',
      `改名 "${oldRef}" -> "${newRef}" 存在引用，需显式 --update-derived 改写：${details}`,
      derivedReferences.length > 0
        ? derivedPath
        : externalLexicons[0]!.path,
    )
  }

  const rewrites: FileRewrite[] = []
  if (renaming && options.updateDerived) {
    if (derivedReferences.length > 0) {
      const before = readTextFile(derivedPath)
      const parsed = parseJson(before, derivedPath)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'derived 清单根必须是 JSON 对象', derivedPath)
      rewrites.push({ path: derivedPath, before, after: `${JSON.stringify(replaceExactRefDeep(parsed, oldRef, newRef), null, 2)}\n` })
    }
    for (const dep of externalLexicons) {
      const before = readTextFile(dep.path)
      const parsed = parseJson(before, dep.path)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'lexicon.json 根必须是 JSON 对象', dep.path)
      rewrites.push({ path: dep.path, before, after: `${JSON.stringify(replaceExactRefDeep(parsed, oldRef, newRef), null, 2)}\n` })
    }
  }

  mkdirSync(setsRoot, { recursive: true })
  const parent = mkdtempSync(join(setsRoot, '.iconsome-edit-'))
  const stage = join(parent, prefix)
  mkdirSync(stage, { recursive: true })
  for (const entry of readdirSync(directory))
    cpSync(join(directory, entry), join(stage, entry), { recursive: true })

  try {
    const manifest = parseNamespaceJson(readFileSync(join(stage, ICONIFY_JSON_FILENAME), 'utf8'), {
      expectedPrefix: prefix,
      path: join(stage, ICONIFY_JSON_FILENAME),
    })
    const originalEntry = manifest.icons[options.name]
    let scaledSource: string | null = null
    if (originalEntry && (options.patch.width !== undefined || options.patch.height !== undefined)) {
      const oldWidth = originalEntry.width ?? manifest.width ?? 24
      const oldHeight = originalEntry.height ?? manifest.height ?? 24
      const newWidth = options.patch.width === undefined
        ? oldWidth
        : options.patch.width === null
          ? manifest.width ?? 24
          : options.patch.width
      const newHeight = options.patch.height === undefined
        ? oldHeight
        : options.patch.height === null
          ? manifest.height ?? 24
          : options.patch.height
      if (newWidth !== oldWidth || newHeight !== oldHeight) {
        try {
          scaledSource = `${normalizedIconToSvg({
            body: scaleIconBody(originalEntry.body, oldWidth, oldHeight, newWidth, newHeight),
            width: newWidth,
            height: newHeight,
          })}\n`
        }
        catch (error) {
          throw new IconifyContributeError('invalid-meta', `调整图标尺寸失败：${errorMessage(error)}`, directory)
        }
      }
    }
    let applied
    try {
      applied = updateNamespaceEntry(manifest, { name: options.name, patch: options.patch })
    }
    catch (error) {
      if (error instanceof Error && 'code' in error)
        throw new IconifyContributeError(mapErrorCode(String((error as { code: unknown }).code)), error.message, directory)
      throw error
    }
    writeFileSync(join(stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(applied.manifest))

    if (renaming && applied.kind === 'icon') {
      const oldSource = join(stage, 'icons', `${options.name}.svg`)
      const newSource = join(stage, 'icons', `${applied.name}.svg`)
      if (existsSync(oldSource)) {
        if (existsSync(newSource))
          throw new IconifyContributeError('icon-conflict', `图标源文件已存在：icons/${applied.name}.svg`, newSource)
        renameSync(oldSource, newSource)
      }
    }

    if (scaledSource !== null) {
      const iconsDirectory = join(stage, 'icons')
      mkdirSync(iconsDirectory, { recursive: true })
      writeFileSync(join(iconsDirectory, `${applied.name}.svg`), scaledSource)
    }

    let lexiconUpdated = false
    const ownLexiconPath = join(stage, 'lexicon.json')
    if (renaming && existsSync(ownLexiconPath) && statSync(ownLexiconPath).isFile()) {
      const parsed = parseJson(readFileSync(ownLexiconPath, 'utf8'), ownLexiconPath)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'lexicon.json 根必须是 JSON 对象', ownLexiconPath)
      let next = replaceExactRefDeep(parsed, oldRef, newRef)
      if (isRecord(next.glyphs) && Object.hasOwn(next.glyphs, options.name)) {
        const glyphs: Record<string, unknown> = {}
        for (const [key, value] of Object.entries(next.glyphs)) {
          if (key === options.name)
            glyphs[applied.name] = value
          else
            glyphs[key] = value
        }
        next = { ...next, glyphs }
      }
      writeFileSync(ownLexiconPath, `${JSON.stringify(next, null, 2)}\n`)
      lexiconUpdated = true
    }

    const built = buildNamespace(stage, { displayPath: `sets/${prefix}` })
    writeFileSync(join(stage, ICONIFY_JSON_FILENAME), built.iconifyJson)

    const result: EditNamespaceEntryResult = {
      prefix,
      previousName: applied.previousName,
      name: applied.name,
      kind: applied.kind,
      changes: applied.changes,
      updatedAliases: applied.updatedAliases,
      dryRun: options.dryRun === true,
      directory,
      version: built.artifact.info?.version ?? null,
      iconCount: Object.keys(built.artifact.icons).length,
      aliasCount: Object.keys(built.artifact.aliases ?? {}).length,
      updatedDerived: renaming && options.updateDerived === true && derivedReferences.length > 0,
      updatedLexicons: renaming && options.updateDerived === true
        ? externalLexicons.map(dep => dep.prefix)
        : [],
      lexiconUpdated,
    }
    if (options.dryRun === true) {
      rmSync(parent, { recursive: true, force: true })
      return result
    }

    let targetBackedUp = false
    let newPlaced = false
    const appliedRewrites: Array<{ path: string, before: string }> = []
    try {
      const backup = join(parent, 'backup')
      renameSync(directory, backup)
      targetBackedUp = true
      renameSync(stage, directory)
      newPlaced = true
      for (const rewrite of rewrites) {
        writeFileSync(rewrite.path, rewrite.after)
        appliedRewrites.push({ path: rewrite.path, before: rewrite.before })
      }
      rmSync(parent, { recursive: true, force: true })
    }
    catch (error) {
      for (const rewrite of appliedRewrites.reverse()) {
        try {
          writeFileSync(rewrite.path, rewrite.before)
        }
        catch {
          // Best effort rollback.
        }
      }
      if (newPlaced && existsSync(directory)) {
        try {
          rmSync(directory, { recursive: true, force: true })
        }
        catch {
          // Best effort rollback.
        }
      }
      if (targetBackedUp) {
        const backup = join(parent, 'backup')
        if (existsSync(backup)) {
          try {
            renameSync(backup, directory)
          }
          catch {
            // Best effort rollback.
          }
        }
      }
      throw error
    }
    return result
  }
  catch (error) {
    rmSync(parent, { recursive: true, force: true })
    if (error instanceof IconifyContributeError)
      throw error
    if (error instanceof IconifyBuildError)
      throw new IconifyContributeError('build-failed', `构建失败：${error.message}`, error.path)
    throw new IconifyContributeError('build-failed', errorMessage(error), directory)
  }
}

function scaleIconBody(body: string, oldWidth: number, oldHeight: number, newWidth: number, newHeight: number): string {
  const document = parseSvg(normalizedIconToSvg({ body, width: oldWidth, height: oldHeight }))
  const root = getRootElement(document)
  const matrix = scaleMatrix(newWidth / oldWidth, newHeight / oldHeight)
  const scaledRoot = {
    ...root,
    attributes: root.attributes.map(attr => attr.name === 'viewBox'
      ? { ...attr, value: `0 0 ${formatNumber(newWidth)} ${formatNumber(newHeight)}` }
      : attr),
    children: root.children.map(node => node.type === 'element' && node.name === 'path'
      ? {
          ...node,
          attributes: node.attributes.map(attr => attr.name === 'd'
            ? {
                ...attr,
                value: transformCanonicalPathData(attr.value, matrix),
              }
            : attr),
        }
      : node),
  }
  const svg = serializeSvg({
    type: 'document',
    children: [scaledRoot],
  })
  return normalizeIconSvg(svg).body
}

function formatNumber(value: number): string {
  const cleaned = Number(value.toFixed(6))
  return String(Object.is(cleaned, -0)
    ? 0
    : cleaned)
}

function resolveDerivedManifestPath(setsRoot: string, override?: string): string {
  return override !== undefined
    ? resolve(override)
    : join(dirname(setsRoot), 'derived', 'registry.json')
}

function scanExactReferences(filePath: string, reference: string): string[] {
  if (!existsSync(filePath) || !statSync(filePath).isFile())
    return []
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  }
  catch {
    return []
  }
  const pattern = exactRefPattern(reference)
  const found = new Set<string>()
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(pattern))
        found.add(match[0])
      return
    }
    if (Array.isArray(value)) {
      for (const item of value)
        visit(item)
      return
    }
    if (isRecord(value)) {
      for (const item of Object.values(value))
        visit(item)
    }
  }
  visit(parsed)
  return [...found].sort(compareStrings)
}

function scanExternalLexicons(setsRoot: string, excludePrefix: string, reference: string): Array<{ path: string, prefix: string, references: string[] }> {
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory())
    return []
  const deps: Array<{ path: string, prefix: string, references: string[] }> = []
  for (const entry of readdirSync(setsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === excludePrefix)
      continue
    const lexiconPath = join(setsRoot, entry.name, 'lexicon.json')
    if (!existsSync(lexiconPath) || !statSync(lexiconPath).isFile())
      continue
    const references = scanExactReferences(lexiconPath, reference)
    if (references.length > 0)
      deps.push({ path: lexiconPath, prefix: entry.name, references })
  }
  return deps
}

function replaceExactRefDeep<T>(value: T, oldRef: string, newRef: string): T {
  if (typeof value === 'string')
    return value.replace(exactRefPattern(oldRef), newRef) as T
  if (Array.isArray(value))
    return value.map(item => replaceExactRefDeep(item, oldRef, newRef)) as T
  if (isRecord(value)) {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value))
      result[key] = replaceExactRefDeep(item, oldRef, newRef)
    return result as T
  }
  return value
}

function exactRefPattern(reference: string): RegExp {
  return new RegExp(`(?<![a-z0-9-])${escapeRegExp(reference)}(?![a-z0-9-])`, 'g')
}

function validatePrefix(prefix: string): string {
  const errors = validatePrefixName(prefix)
  if (errors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${prefix}" 不合法：${errors[0]}`, prefix)
  return prefix
}

function mapErrorCode(code: string): IconifyContributeError['code'] {
  const allowed = new Set<IconifyContributeError['code']>([
    'invalid-prefix',
    'invalid-icon-name',
    'invalid-alias',
    'invalid-meta',
    'invalid-manifest',
    'invalid-source',
    'icon-exists',
    'icon-conflict',
    'alias-conflict',
    'parent-not-found',
    'entry-not-found',
    'last-icon',
    'alias-dependency',
    'invalid-import',
    'build-failed',
  ])
  return allowed.has(code as IconifyContributeError['code'])
    ? code as IconifyContributeError['code']
    : 'invalid-meta'
}

function readTextFile(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  }
  catch (error) {
    throw new IconifyContributeError('invalid-manifest', `无法读取文件（${path}）：${errorMessage(error)}`, path)
  }
}

function parseJson(raw: string, path: string): unknown {
  try {
    return JSON.parse(raw)
  }
  catch (error) {
    throw new IconifyContributeError('invalid-manifest', `无法解析 JSON（${path}）：${errorMessage(error)}`, path)
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
