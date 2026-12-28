import type { IconifyJSON } from './schema.ts'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildNamespace, IconifyBuildError } from './build.ts'
import { IconifyContributeError } from './contribute.ts'
import { parseNamespaceJson, serializeNamespaceJson } from './namespace.ts'
import { ICONIFY_JSON_FILENAME, validatePrefixName } from './schema.ts'

export interface RenameNamespaceOptions {
  prefix: string
  newPrefix: string
  setsRoot: string
  /** Derived manifest path (defaults to `<sets parent>/derived/registry.json`). */
  derivedManifestPath?: string
  /** Explicitly rewrite derived/lexicon references to the old prefix. */
  updateDerived?: boolean
  /** Replace an existing target namespace (atomic). */
  force?: boolean
  dryRun?: boolean
}

export interface RenameNamespaceResult {
  oldPrefix: string
  newPrefix: string
  directory: string
  dryRun: boolean
  lexiconRenamed: boolean
  derivedReferences: string[]
  lexiconReferences: string[]
  updatedDerived: boolean
  updatedLexicons: string[]
  version: string | null
  iconCount: number
  aliasCount: number
}

export interface DeleteNamespaceOptions {
  prefix: string
  setsRoot: string
  derivedManifestPath?: string
  /** Required to delete a namespace (even when there are no dependencies). */
  force?: boolean
  dryRun?: boolean
}

export interface DeleteNamespaceResult {
  prefix: string
  directory: string
  dryRun: boolean
  deleted: boolean
  derivedReferences: string[]
  lexiconReferences: string[]
}

interface ExternalLexiconDependency {
  path: string
  prefix: string
  references: string[]
}

interface FileRewrite {
  path: string
  before: string
  after: string
}

/** Renames a namespace prefix, migrating manifest/lexicon and guarding derived/lexicon references. */
export function renameNamespace(options: RenameNamespaceOptions): RenameNamespaceResult {
  const oldPrefix = validatePrefix(options.prefix)
  const newPrefix = validatePrefix(options.newPrefix)
  if (oldPrefix === newPrefix)
    throw new IconifyContributeError('invalid-prefix', `新 prefix 不能与原 prefix 相同：${oldPrefix}`, options.newPrefix)
  const setsRoot = resolve(options.setsRoot)
  const oldDir = join(setsRoot, oldPrefix)
  const targetDir = join(setsRoot, newPrefix)
  const manifestPath = join(oldDir, ICONIFY_JSON_FILENAME)
  if (!existsSync(oldDir) || !statSync(oldDir).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${oldPrefix}（${oldDir}）`, oldDir)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)
  if (existsSync(targetDir) && !options.force)
    throw new IconifyContributeError('namespace-exists', `目标命名空间已存在：${newPrefix}（${targetDir}）`, targetDir)

  const derivedPath = resolveDerivedManifestPath(setsRoot, options.derivedManifestPath)
  const derivedReferences = scanReferencesInFile(derivedPath, oldPrefix)
  const externalLexicons = scanExternalLexicons(setsRoot, oldPrefix, oldPrefix)
  const lexiconReferences = externalLexicons.flatMap(dep => dep.references)
  if ((derivedReferences.length > 0 || lexiconReferences.length > 0) && !options.updateDerived) {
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
      `存在指向 "${oldPrefix}" 的引用，需显式 --update-derived 改写：${details}`,
      derivedReferences.length > 0
        ? derivedPath
        : externalLexicons[0]!.path,
    )
  }

  const rewrites: FileRewrite[] = []
  if (options.updateDerived) {
    if (derivedReferences.length > 0) {
      const before = readTextFile(derivedPath, 'invalid-manifest', `无法读取 derived 清单：${derivedPath}`)
      const parsed = parseJson(before, derivedPath)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'derived 清单根必须是 JSON 对象', derivedPath)
      const after = `${JSON.stringify(rewriteStringsDeep(parsed, oldPrefix, newPrefix), null, 2)}\n`
      rewrites.push({ path: derivedPath, before, after })
    }
    for (const dep of externalLexicons) {
      const before = readTextFile(dep.path, 'invalid-manifest', `无法读取 lexicon：${dep.path}`)
      const parsed = parseJson(before, dep.path)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'lexicon.json 根必须是 JSON 对象', dep.path)
      const after = `${JSON.stringify(rewriteStringsDeep(parsed, oldPrefix, newPrefix), null, 2)}\n`
      rewrites.push({ path: dep.path, before, after })
    }
  }

  mkdirSync(setsRoot, { recursive: true })
  const parent = mkdtempSync(join(setsRoot, '.iconsome-rename-'))
  const stage = join(parent, newPrefix)
  mkdirSync(stage, { recursive: true })
  for (const entry of readdirSync(oldDir))
    cpSync(join(oldDir, entry), join(stage, entry), { recursive: true })

  try {
    const manifest = readManifest(join(stage, ICONIFY_JSON_FILENAME))
    const nextManifest: IconifyJSON = { ...manifest, prefix: newPrefix }
    writeFileSync(join(stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(nextManifest))

    let lexiconRenamed = false
    const ownLexiconPath = join(stage, 'lexicon.json')
    if (existsSync(ownLexiconPath) && statSync(ownLexiconPath).isFile()) {
      const parsed = parseJson(readFileSync(ownLexiconPath, 'utf8'), ownLexiconPath)
      if (!isRecord(parsed))
        throw new IconifyContributeError('invalid-manifest', 'lexicon.json 根必须是 JSON 对象', ownLexiconPath)
      const rewritten = rewriteStringsDeep({ ...parsed, prefix: newPrefix }, oldPrefix, newPrefix)
      writeFileSync(ownLexiconPath, `${JSON.stringify(rewritten, null, 2)}\n`)
      lexiconRenamed = true
    }

    const built = buildNamespace(stage, { displayPath: `sets/${newPrefix}` })
    writeFileSync(join(stage, ICONIFY_JSON_FILENAME), built.iconifyJson)

    const result: RenameNamespaceResult = {
      oldPrefix,
      newPrefix,
      directory: targetDir,
      dryRun: options.dryRun === true,
      lexiconRenamed,
      derivedReferences,
      lexiconReferences,
      updatedDerived: options.updateDerived === true && derivedReferences.length > 0,
      updatedLexicons: options.updateDerived === true
        ? externalLexicons.map(dep => dep.prefix)
        : [],
      version: built.artifact.info?.version ?? null,
      iconCount: Object.keys(built.artifact.icons).length,
      aliasCount: Object.keys(built.artifact.aliases ?? {}).length,
    }
    if (options.dryRun === true) {
      rmSync(parent, { recursive: true, force: true })
      return result
    }

    let targetBackedUp = false
    let oldBackedUp = false
    let newPlaced = false
    const appliedRewrites: Array<{ path: string, before: string }> = []
    try {
      const backupTarget = join(parent, 'backup-target')
      if (existsSync(targetDir)) {
        renameSync(targetDir, backupTarget)
        targetBackedUp = true
      }
      const backupOld = join(parent, 'backup-old')
      renameSync(oldDir, backupOld)
      oldBackedUp = true
      renameSync(stage, targetDir)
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
      if (newPlaced && existsSync(targetDir)) {
        try {
          rmSync(targetDir, { recursive: true, force: true })
        }
        catch {
          // Best effort rollback.
        }
      }
      if (oldBackedUp) {
        const backupOld = join(parent, 'backup-old')
        if (existsSync(backupOld)) {
          try {
            renameSync(backupOld, oldDir)
          }
          catch {
            // Best effort rollback.
          }
        }
      }
      if (targetBackedUp) {
        const backupTarget = join(parent, 'backup-target')
        if (existsSync(backupTarget)) {
          try {
            renameSync(backupTarget, targetDir)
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
    throw new IconifyContributeError('build-failed', errorMessage(error), oldDir)
  }
}

/** Deletes a namespace directory (explicit --force required unless dry-run). */
export function deleteNamespace(options: DeleteNamespaceOptions): DeleteNamespaceResult {
  const prefix = validatePrefix(options.prefix)
  const setsRoot = resolve(options.setsRoot)
  const directory = join(setsRoot, prefix)
  if (!existsSync(directory) || !statSync(directory).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${prefix}（${directory}）`, directory)
  if (options.dryRun !== true && !options.force) {
    throw new IconifyContributeError(
      'force-required',
      `删除命名空间 "${prefix}" 需要显式 --force 确认（可先用 --dry-run 查看影响）`,
      directory,
    )
  }

  const derivedPath = resolveDerivedManifestPath(setsRoot, options.derivedManifestPath)
  const derivedReferences = scanReferencesInFile(derivedPath, prefix)
  const externalLexicons = scanExternalLexicons(setsRoot, prefix, prefix)
  const lexiconReferences = externalLexicons.flatMap(dep => dep.references)
  const result: DeleteNamespaceResult = {
    prefix,
    directory,
    dryRun: options.dryRun === true,
    deleted: false,
    derivedReferences,
    lexiconReferences,
  }
  if (options.dryRun === true)
    return result

  const parent = mkdtempSync(join(setsRoot, '.iconsome-delete-'))
  const deletedPath = join(parent, 'deleted')
  try {
    renameSync(directory, deletedPath)
  }
  catch (error) {
    rmSync(parent, { recursive: true, force: true })
    throw new IconifyContributeError('build-failed', `无法删除命名空间：${errorMessage(error)}`, directory)
  }
  try {
    rmSync(parent, { recursive: true, force: true })
  }
  catch {
    // The namespace has already been moved out; leave cleanup best effort.
  }
  return { ...result, deleted: true }
}

function resolveDerivedManifestPath(setsRoot: string, override?: string): string {
  return override !== undefined
    ? resolve(override)
    : join(dirname(setsRoot), 'derived', 'registry.json')
}

function scanExternalLexicons(setsRoot: string, prefix: string, excludePrefix: string): ExternalLexiconDependency[] {
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory())
    return []
  const deps: ExternalLexiconDependency[] = []
  for (const entry of readdirSync(setsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === excludePrefix)
      continue
    const lexiconPath = join(setsRoot, entry.name, 'lexicon.json')
    if (!existsSync(lexiconPath) || !statSync(lexiconPath).isFile())
      continue
    const references = scanReferencesInFile(lexiconPath, prefix)
    if (references.length > 0)
      deps.push({ path: lexiconPath, prefix: entry.name, references })
  }
  return deps
}

function scanReferencesInFile(filePath: string, prefix: string): string[] {
  if (!existsSync(filePath) || !statSync(filePath).isFile())
    return []
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  }
  catch {
    return []
  }
  const references = new Set<string>()
  collectReferences(parsed, prefix, references)
  return [...references].sort(compareStrings)
}

function collectReferences(value: unknown, prefix: string, output: Set<string>): void {
  if (typeof value === 'string') {
    for (const match of value.matchAll(referencePattern(prefix)))
      output.add(match[0])
    return
  }
  if (Array.isArray(value)) {
    for (const item of value)
      collectReferences(item, prefix, output)
    return
  }
  if (isRecord(value)) {
    for (const item of Object.values(value))
      collectReferences(item, prefix, output)
  }
}

function rewriteStringsDeep<T>(value: T, oldPrefix: string, newPrefix: string): T {
  if (typeof value === 'string')
    return value.replace(referencePattern(oldPrefix), `${newPrefix}:$1`) as T
  if (Array.isArray(value))
    return value.map(item => rewriteStringsDeep(item, oldPrefix, newPrefix)) as T
  if (isRecord(value)) {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value))
      result[key] = rewriteStringsDeep(item, oldPrefix, newPrefix)
    return result as T
  }
  return value
}

function referencePattern(prefix: string): RegExp {
  return new RegExp(`${escapeRegExp(prefix)}:([a-z0-9]+(?:-[a-z0-9]+)*)`, 'g')
}

function validatePrefix(prefix: string): string {
  const errors = validatePrefixName(prefix)
  if (errors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${prefix}" 不合法：${errors[0]}`, prefix)
  return prefix
}

function readManifest(manifestPath: string): IconifyJSON {
  const raw = readTextFile(manifestPath, 'invalid-manifest', `无法读取 ${ICONIFY_JSON_FILENAME}：${manifestPath}`)
  try {
    return parseNamespaceJson(raw, { path: manifestPath })
  }
  catch (error) {
    if (error instanceof IconifyContributeError)
      throw error
    throw new IconifyContributeError('invalid-manifest', errorMessage(error), manifestPath)
  }
}

function readTextFile(path: string, code: 'invalid-manifest', message: string): string {
  try {
    return readFileSync(path, 'utf8')
  }
  catch (error) {
    throw new IconifyContributeError(code, `${message}（${errorMessage(error)}）`, path)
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
