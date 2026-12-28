import type { SetNamespaceIconOptions, UpsertNamespaceAliasOptions } from './namespace.ts'
import type { IconifyAlias, IconifyIcon, IconifyInfo, IconifyJSON } from './schema.ts'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildNamespace, IconifyBuildError } from './build.ts'
import { IconifyContributeError } from './contribute.ts'
import {
  NamespaceOperationError,
  parseNamespaceJson,
  serializeNamespaceJson,
  setNamespaceIcon,
  upsertNamespaceAlias,
} from './namespace.ts'
import { IconNormalizeError, normalizeIconSvg } from './normalize.ts'
import { ICONIFY_JSON_FILENAME, ICONS_DIRECTORY_NAME, validateIconName, validatePrefixName } from './schema.ts'
import { validateIconifyData } from './validate-data.ts'

export type NamespaceImportMode = 'create' | 'merge' | 'replace'
export type NamespaceImportSourceKind = 'json' | 'bundle' | 'svg-dir'

export interface NamespaceImportConflict {
  name: string
  kind: 'icon' | 'alias'
  reason: string
}

export interface ImportNamespaceOptions {
  prefix: string
  /** Iconify JSON file, namespace bundle directory or bare SVG directory. */
  sourcePath: string
  setsRoot: string
  mode?: NamespaceImportMode
  force?: boolean
  dryRun?: boolean
}

export interface ImportNamespaceResult {
  prefix: string
  sourcePath: string
  sourceKind: NamespaceImportSourceKind
  mode: NamespaceImportMode
  dryRun: boolean
  directory: string
  addedIcons: string[]
  updatedIcons: string[]
  skippedIcons: string[]
  addedAliases: string[]
  updatedAliases: string[]
  skippedAliases: string[]
  conflicts: NamespaceImportConflict[]
  lexiconCopied: boolean
  version: string | null
  iconCount: number
  aliasCount: number
}

export interface CloneNamespaceOptions {
  sourcePrefix: string
  targetPrefix: string
  setsRoot: string
  name?: string
  withLexicon?: boolean
  force?: boolean
  dryRun?: boolean
}

export interface CloneNamespaceResult {
  sourcePrefix: string
  targetPrefix: string
  sourcePath: string
  directory: string
  dryRun: boolean
  addedIcons: string[]
  addedAliases: string[]
  lexiconCopied: boolean
  readmeCopied: boolean
  name: string
  version: string | null
  iconCount: number
  aliasCount: number
}

export interface BatchAddIconInput {
  name: string
  svgPath: string
}

export interface AddIconsBatchOptions {
  prefix: string
  setsRoot: string
  icons: readonly BatchAddIconInput[]
  force?: boolean
  dryRun?: boolean
}

export interface AddIconsBatchResult {
  prefix: string
  directory: string
  dryRun: boolean
  added: string[]
  updated: string[]
  version: string | null
  iconCount: number
  aliasCount: number
}

type IconMetadata = NonNullable<SetNamespaceIconOptions['metadata']>
type AliasMetadata = Omit<UpsertNamespaceAliasOptions, 'aliasName' | 'parent'>

interface ParsedSourceIcon {
  name: string
  svg?: string
  body?: string
  width: number
  height: number
  metadata: IconMetadata
}

interface ParsedSourceAlias {
  name: string
  parent: string
  options: AliasMetadata
}

interface ParsedNamespaceSource {
  sourceKind: NamespaceImportSourceKind
  sourcePath: string
  prefix: string | null
  width: number
  height: number
  info?: IconifyInfo
  icons: ParsedSourceIcon[]
  aliases: ParsedSourceAlias[]
  lexiconJson: string | null
  readmeText: string | null
}

interface StageContext {
  parent: string
  stage: string
  targetDir: string
}

/** Imports a standard Iconify JSON, namespace bundle directory or bare SVG directory into sets/. */
export function importNamespace(options: ImportNamespaceOptions): ImportNamespaceResult {
  const prefix = validateTargetPrefix(options.prefix)
  const setsRoot = resolve(options.setsRoot)
  const targetDir = join(setsRoot, prefix)
  const targetExists = existsSync(targetDir)
  const mode: NamespaceImportMode = options.mode ?? (options.force && targetExists
    ? 'replace'
    : 'create')
  if (mode === 'create' && targetExists)
    throw new IconifyContributeError('namespace-exists', `命名空间已存在：${prefix}（${targetDir}）`, targetDir)
  if (mode === 'merge') {
    if (!targetExists || !statSync(targetDir).isDirectory())
      throw new IconifyContributeError('namespace-not-found', `合并目标命名空间不存在：${prefix}（${targetDir}）`, targetDir)
    if (!existsSync(join(targetDir, ICONIFY_JSON_FILENAME)))
      throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, join(targetDir, ICONIFY_JSON_FILENAME))
  }

  const source = parseImportSource(resolve(options.sourcePath))
  const displayPath = `sets/${prefix}`
  const ctx = createStage(setsRoot, prefix, mode === 'merge'
    ? targetDir
    : undefined)
  try {
    const result: ImportNamespaceResult = {
      prefix,
      sourcePath: source.sourcePath,
      sourceKind: source.sourceKind,
      mode,
      dryRun: options.dryRun === true,
      directory: targetDir,
      addedIcons: [],
      updatedIcons: [],
      skippedIcons: [],
      addedAliases: [],
      updatedAliases: [],
      skippedAliases: [],
      conflicts: [],
      lexiconCopied: false,
      version: null,
      iconCount: 0,
      aliasCount: 0,
    }

    let built
    if (mode === 'merge') {
      const manifest = readStageManifest(ctx.stage)
      let current = manifest
      const iconSources = new Map<string, string>()
      for (const icon of source.icons) {
        const aliases = current.aliases ?? {}
        if (Object.hasOwn(aliases, icon.name)) {
          result.skippedIcons.push(icon.name)
          result.conflicts.push({ name: icon.name, kind: 'icon', reason: 'alias-conflict' })
          continue
        }
        const exists = Object.hasOwn(current.icons, icon.name)
        if (exists && !options.force) {
          result.skippedIcons.push(icon.name)
          result.conflicts.push({ name: icon.name, kind: 'icon', reason: 'icon-exists' })
          continue
        }
        const input = iconInput(icon)
        const applied = applyNamespaceError(() => setNamespaceIcon(current, {
          name: icon.name,
          ...input,
          ...(exists
            ? {}
            : { metadata: icon.metadata }),
          force: exists,
        }), source.sourcePath)
        current = applied.manifest
        iconSources.set(icon.name, applied.source)
        if (exists)
          result.updatedIcons.push(icon.name)
        else
          result.addedIcons.push(icon.name)
      }
      for (const alias of source.aliases) {
        if (Object.hasOwn(current.icons, alias.name)) {
          result.skippedAliases.push(alias.name)
          result.conflicts.push({ name: alias.name, kind: 'alias', reason: 'icon-conflict' })
          continue
        }
        if (!Object.hasOwn(current.icons, alias.parent)) {
          result.skippedAliases.push(alias.name)
          result.conflicts.push({ name: alias.name, kind: 'alias', reason: 'parent-not-found' })
          continue
        }
        const exists = Object.hasOwn(current.aliases ?? {}, alias.name)
        if (exists && !options.force) {
          result.skippedAliases.push(alias.name)
          result.conflicts.push({ name: alias.name, kind: 'alias', reason: 'alias-conflict' })
          continue
        }
        const applied = applyNamespaceError(() => upsertNamespaceAlias(current, {
          aliasName: alias.name,
          parent: alias.parent,
          ...alias.options,
        }), source.sourcePath)
        current = applied.manifest
        if (exists)
          result.updatedAliases.push(alias.name)
        else
          result.addedAliases.push(alias.name)
      }
      writeFileSync(join(ctx.stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(current))
      writeStageSources(ctx.stage, iconSources)
      built = finalizeStage(ctx, displayPath)
    }
    else {
      const fresh = buildFreshFromSource(source, prefix)
      result.addedIcons.push(...fresh.addedIcons)
      result.addedAliases.push(...fresh.addedAliases)
      if (source.lexiconJson !== null) {
        const lexicon = rewriteLexiconPrefix(source.lexiconJson, prefix, join(source.sourcePath, 'lexicon.json'))
        writeFileSync(join(ctx.stage, 'lexicon.json'), lexicon)
        result.lexiconCopied = true
      }
      writeFileSync(join(ctx.stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(fresh.manifest))
      writeStageSources(ctx.stage, fresh.sources)
      built = finalizeStage(ctx, displayPath)
    }

    result.version = built.artifact.info?.version ?? null
    result.iconCount = Object.keys(built.artifact.icons).length
    result.aliasCount = Object.keys(built.artifact.aliases ?? {}).length
    if (options.dryRun === true)
      cleanupStage(ctx)
    else
      commitStage(ctx)
    return result
  }
  catch (error) {
    cleanupStage(ctx)
    throw normalizeTransferError(error)
  }
}

/** Clones a namespace directory to a new prefix (rewrites prefix, optionally copies lexicon/README). */
export function cloneNamespace(options: CloneNamespaceOptions): CloneNamespaceResult {
  const sourcePrefix = validateSourcePrefix(options.sourcePrefix)
  const targetPrefix = validateTargetPrefix(options.targetPrefix)
  if (sourcePrefix === targetPrefix)
    throw new IconifyContributeError('invalid-prefix', `目标 prefix 不能与源 prefix 相同：${sourcePrefix}`, options.targetPrefix)
  const setsRoot = resolve(options.setsRoot)
  const sourcePath = join(setsRoot, sourcePrefix)
  if (!existsSync(sourcePath) || !statSync(sourcePath).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `源命名空间不存在：${sourcePrefix}（${sourcePath}）`, sourcePath)
  const targetDir = join(setsRoot, targetPrefix)
  if (existsSync(targetDir) && !options.force)
    throw new IconifyContributeError('namespace-exists', `目标命名空间已存在：${targetPrefix}（${targetDir}）`, targetDir)
  const source = parseImportSource(sourcePath)
  if (source.sourceKind !== 'bundle')
    throw new IconifyContributeError('missing-manifest', `源命名空间缺少 ${ICONIFY_JSON_FILENAME}`, join(sourcePath, ICONIFY_JSON_FILENAME))
  if (options.name !== undefined && options.name.trim() === '')
    throw new IconifyContributeError('invalid-meta', 'name 不能为空', options.name)

  const ctx = createStage(setsRoot, targetPrefix)
  try {
    const fresh = buildFreshFromSource(source, targetPrefix, options.name?.trim())
    let lexiconCopied = false
    if (options.withLexicon && source.lexiconJson !== null) {
      const lexicon = rewriteLexiconPrefix(source.lexiconJson, targetPrefix, join(sourcePath, 'lexicon.json'))
      writeFileSync(join(ctx.stage, 'lexicon.json'), lexicon)
      lexiconCopied = true
    }
    let readmeCopied = false
    if (source.readmeText !== null) {
      writeFileSync(join(ctx.stage, 'README.md'), source.readmeText)
      readmeCopied = true
    }
    writeFileSync(join(ctx.stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(fresh.manifest))
    writeStageSources(ctx.stage, fresh.sources)
    const built = finalizeStage(ctx, `sets/${targetPrefix}`)
    const result: CloneNamespaceResult = {
      sourcePrefix,
      targetPrefix,
      sourcePath,
      directory: targetDir,
      dryRun: options.dryRun === true,
      addedIcons: fresh.addedIcons,
      addedAliases: fresh.addedAliases,
      lexiconCopied,
      readmeCopied,
      name: built.artifact.info?.name ?? targetPrefix,
      version: built.artifact.info?.version ?? null,
      iconCount: Object.keys(built.artifact.icons).length,
      aliasCount: Object.keys(built.artifact.aliases ?? {}).length,
    }
    if (options.dryRun === true)
      cleanupStage(ctx)
    else
      commitStage(ctx)
    return result
  }
  catch (error) {
    cleanupStage(ctx)
    throw normalizeTransferError(error)
  }
}

/** Adds multiple SVG icons atomically; any conflict or build failure leaves the namespace untouched. */
export function addIconsBatch(options: AddIconsBatchOptions): AddIconsBatchResult {
  const prefix = validateTargetPrefix(options.prefix)
  if (options.icons.length === 0)
    throw new IconifyContributeError('invalid-meta', '至少需要提供一个图标', prefix)
  const setsRoot = resolve(options.setsRoot)
  const targetDir = join(setsRoot, prefix)
  const manifestPath = join(targetDir, ICONIFY_JSON_FILENAME)
  if (!existsSync(targetDir) || !statSync(targetDir).isDirectory())
    throw new IconifyContributeError('namespace-not-found', `命名空间不存在：${prefix}（${targetDir}）`, targetDir)
  if (!existsSync(manifestPath) || !statSync(manifestPath).isFile())
    throw new IconifyContributeError('missing-manifest', `缺少 ${ICONIFY_JSON_FILENAME}`, manifestPath)

  const seenNames = new Set<string>()
  const sources: Array<{ name: string, svg: string, svgPath: string }> = []
  for (const item of options.icons) {
    const nameErrors = validateIconName(item.name)
    if (nameErrors.length > 0)
      throw new IconifyContributeError('invalid-icon-name', `图标名 "${item.name}" 不合法：${nameErrors[0]}`, item.svgPath)
    if (seenNames.has(item.name))
      throw new IconifyContributeError('icon-conflict', `批量中图标名重复："${item.name}"`, item.name)
    seenNames.add(item.name)
    const svg = readTextFile(item.svgPath, 'source-not-found', `SVG 文件不存在：${item.svgPath}`)
    try {
      normalizeIconSvg(svg)
    }
    catch (error) {
      if (error instanceof IconNormalizeError)
        throw new IconifyContributeError('invalid-source', `SVG 规范化失败：${error.message}`, item.svgPath)
      throw error
    }
    sources.push({ name: item.name, svg, svgPath: item.svgPath })
  }

  const targetManifest = readJsonManifest(manifestPath)
  const targetAliases = targetManifest.aliases ?? {}
  for (const item of sources) {
    if (Object.hasOwn(targetAliases, item.name))
      throw new IconifyContributeError('alias-conflict', `名称 "${item.name}" 已被别名（alias）占用`, manifestPath)
    if (Object.hasOwn(targetManifest.icons, item.name) && !options.force)
      throw new IconifyContributeError('icon-exists', `图标 "${item.name}" 已存在（可使用 --force 覆盖）`, item.svgPath)
  }

  const ctx = createStage(setsRoot, prefix, targetDir)
  try {
    let current = readJsonManifest(join(ctx.stage, ICONIFY_JSON_FILENAME))
    const files = new Map<string, string>()
    const added: string[] = []
    const updated: string[] = []
    for (const item of sources) {
      const exists = Object.hasOwn(current.icons, item.name)
      const applied = applyNamespaceError(() => setNamespaceIcon(current, {
        name: item.name,
        svg: item.svg,
        force: exists,
      }), item.svgPath)
      current = applied.manifest
      files.set(item.name, applied.source)
      if (exists)
        updated.push(item.name)
      else
        added.push(item.name)
    }
    writeFileSync(join(ctx.stage, ICONIFY_JSON_FILENAME), serializeNamespaceJson(current))
    writeStageSources(ctx.stage, files)
    const built = finalizeStage(ctx, `sets/${prefix}`)
    const result: AddIconsBatchResult = {
      prefix,
      directory: targetDir,
      dryRun: options.dryRun === true,
      added,
      updated,
      version: built.artifact.info?.version ?? null,
      iconCount: Object.keys(built.artifact.icons).length,
      aliasCount: Object.keys(built.artifact.aliases ?? {}).length,
    }
    if (options.dryRun === true)
      cleanupStage(ctx)
    else
      commitStage(ctx)
    return result
  }
  catch (error) {
    cleanupStage(ctx)
    throw normalizeTransferError(error)
  }
}

function parseImportSource(sourcePath: string): ParsedNamespaceSource {
  if (!existsSync(sourcePath))
    throw new IconifyContributeError('source-not-found', `导入源不存在：${sourcePath}`, sourcePath)
  const stats = statSync(sourcePath)
  if (stats.isFile())
    return parseJsonSource(sourcePath)
  if (!stats.isDirectory())
    throw new IconifyContributeError('invalid-import', `不支持的导入源类型：${sourcePath}`, sourcePath)

  const manifestPath = join(sourcePath, ICONIFY_JSON_FILENAME)
  if (existsSync(manifestPath) && statSync(manifestPath).isFile())
    return parseBundleSource(sourcePath, manifestPath)

  const entries = readdirSync(sourcePath, { withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('.') && entry.name.toLowerCase().endsWith('.svg'))
    .sort((a, b) => compareStrings(a.name, b.name))
  if (entries.length === 0)
    throw new IconifyContributeError('invalid-import', `目录缺少 ${ICONIFY_JSON_FILENAME} 或 SVG 文件：${sourcePath}`, sourcePath)
  const icons: ParsedSourceIcon[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    const name = entry.name.slice(0, -'.svg'.length)
    const nameErrors = validateIconName(name)
    if (nameErrors.length > 0)
      throw new IconifyContributeError('invalid-import', `SVG 文件名不是合法图标名 "${entry.name}"：${nameErrors[0]}`, join(sourcePath, entry.name))
    if (seen.has(name))
      throw new IconifyContributeError('invalid-import', `SVG 文件名重复："${entry.name}"`, join(sourcePath, entry.name))
    seen.add(name)
    const svgPath = join(sourcePath, entry.name)
    icons.push({
      name,
      svg: readTextFile(svgPath, 'invalid-import', `无法读取 SVG 文件：${svgPath}`),
      width: 24,
      height: 24,
      metadata: {},
    })
  }
  return {
    sourceKind: 'svg-dir',
    sourcePath,
    prefix: null,
    width: 24,
    height: 24,
    icons,
    aliases: [],
    lexiconJson: null,
    readmeText: null,
  }
}

function parseJsonSource(sourcePath: string): ParsedNamespaceSource {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(sourcePath, 'utf8'))
  }
  catch (error) {
    throw new IconifyContributeError('invalid-import', `无法解析导入 JSON：${errorMessage(error)}`, sourcePath)
  }
  const manifest = normalizeSourceManifest(raw, sourcePath)
  return parsedSourceFromManifest(manifest, 'json', sourcePath)
}

function parseBundleSource(directory: string, manifestPath: string): ParsedNamespaceSource {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(manifestPath, 'utf8'))
  }
  catch (error) {
    throw new IconifyContributeError('invalid-import', `无法解析 ${ICONIFY_JSON_FILENAME}：${errorMessage(error)}`, manifestPath)
  }
  const manifest = normalizeSourceManifest(raw, manifestPath)
  const iconsDirectory = join(directory, ICONS_DIRECTORY_NAME)
  const icons: ParsedSourceIcon[] = []
  for (const name of Object.keys(manifest.icons).sort(compareStrings)) {
    const icon = manifest.icons[name]!
    const svgPath = join(iconsDirectory, `${name}.svg`)
    const hasSvg = existsSync(svgPath) && statSync(svgPath).isFile()
    const iconWidth = icon.width ?? manifest.width ?? 24
    const iconHeight = icon.height ?? manifest.height ?? 24
    icons.push({
      name,
      ...(hasSvg
        ? {
            svg: readTextFile(svgPath, 'invalid-import', `无法读取 SVG 文件：${svgPath}`),
          }
        : { body: icon.body, width: iconWidth, height: iconHeight }),
      width: iconWidth,
      height: iconHeight,
      metadata: metadataFromIcon(icon),
    })
  }
  const aliases = parsedAliasesFromManifest(manifest)
  const lexiconPath = join(directory, 'lexicon.json')
  const lexiconJson = existsSync(lexiconPath) && statSync(lexiconPath).isFile()
    ? readFileSync(lexiconPath, 'utf8')
    : null
  const readmePath = join(directory, 'README.md')
  const readmeText = existsSync(readmePath) && statSync(readmePath).isFile()
    ? readFileSync(readmePath, 'utf8')
    : null
  return {
    sourceKind: 'bundle',
    sourcePath: directory,
    prefix: manifest.prefix,
    width: manifest.width ?? 24,
    height: manifest.height ?? 24,
    ...(manifest.info
      ? { info: manifest.info }
      : {}),
    icons,
    aliases,
    lexiconJson,
    readmeText,
  }
}

function parsedSourceFromManifest(manifest: IconifyJSON, sourceKind: NamespaceImportSourceKind, sourcePath: string): ParsedNamespaceSource {
  const width = manifest.width ?? 24
  const height = manifest.height ?? 24
  return {
    sourceKind,
    sourcePath,
    prefix: manifest.prefix,
    width,
    height,
    ...(manifest.info
      ? { info: manifest.info }
      : {}),
    icons: Object.keys(manifest.icons).sort(compareStrings).map((name) => {
      const icon = manifest.icons[name]!
      const iconWidth = icon.width ?? width
      const iconHeight = icon.height ?? height
      return {
        name,
        body: icon.body,
        width: iconWidth,
        height: iconHeight,
        metadata: metadataFromIcon(icon),
      }
    }),
    aliases: parsedAliasesFromManifest(manifest),
    lexiconJson: null,
    readmeText: null,
  }
}

function parsedAliasesFromManifest(manifest: IconifyJSON): ParsedSourceAlias[] {
  return Object.keys(manifest.aliases ?? {}).sort(compareStrings).map((name) => {
    const alias = manifest.aliases![name]!
    return {
      name,
      parent: alias.parent,
      options: aliasMetadata(alias),
    }
  })
}

function normalizeSourceManifest(raw: unknown, sourcePath: string): IconifyJSON {
  let candidate = raw
  if (isRecord(raw)) {
    candidate = {
      ...raw,
      width: raw.width === undefined
        ? 24
        : raw.width,
      height: raw.height === undefined
        ? 24
        : raw.height,
      prefix: typeof raw.prefix === 'string'
        ? raw.prefix
        : 'imported',
    }
  }
  try {
    return parseNamespaceJson(candidate, { path: sourcePath })
  }
  catch (error) {
    if (error instanceof NamespaceOperationError)
      throw new IconifyContributeError('invalid-import', error.message, sourcePath)
    throw error
  }
}

function buildFreshFromSource(source: ParsedNamespaceSource, prefix: string, nameOverride?: string): {
  manifest: IconifyJSON
  sources: Map<string, string>
  addedIcons: string[]
  addedAliases: string[]
} {
  const info: Record<string, unknown> = isRecord(source.info)
    ? JSON.parse(JSON.stringify(source.info)) as Record<string, unknown>
    : { name: prefix }
  if (typeof info.name !== 'string' || info.name.trim() === '')
    info.name = prefix
  if (nameOverride !== undefined)
    info.name = nameOverride
  const initial: IconifyJSON = {
    prefix,
    info: info as unknown as IconifyInfo,
    width: source.width,
    height: source.height,
    icons: {},
  } as unknown as IconifyJSON

  let current = initial
  const sources = new Map<string, string>()
  const addedIcons: string[] = []
  for (const icon of source.icons) {
    const applied = applyNamespaceError(() => setNamespaceIcon(current, {
      name: icon.name,
      ...iconInput(icon),
      metadata: icon.metadata,
      force: false,
    }), source.sourcePath)
    current = applied.manifest
    sources.set(icon.name, applied.source)
    addedIcons.push(icon.name)
  }
  const addedAliases: string[] = []
  for (const alias of source.aliases) {
    const applied = applyNamespaceError(() => upsertNamespaceAlias(current, {
      aliasName: alias.name,
      parent: alias.parent,
      ...alias.options,
    }), source.sourcePath)
    current = applied.manifest
    addedAliases.push(alias.name)
  }
  return {
    manifest: current,
    sources,
    addedIcons,
    addedAliases,
  }
}

function iconInput(icon: ParsedSourceIcon): { svg: string } | { body: string, width: number, height: number } {
  return icon.svg !== undefined
    ? { svg: icon.svg }
    : { body: icon.body ?? '', width: icon.width, height: icon.height }
}

function metadataFromIcon(icon: IconifyIcon): IconMetadata {
  const metadata: Record<string, unknown> = {}
  for (const key of [
    'left',
    'top',
    'right',
    'bottom',
    'rotate',
    'hFlip',
    'vFlip',
    'hidden',
  ] as const) {
    if (Object.hasOwn(icon, key))
      metadata[key] = (icon as unknown as Record<string, unknown>)[key]
  }
  return metadata as IconMetadata
}

function aliasMetadata(alias: IconifyAlias): AliasMetadata {
  const options: Record<string, unknown> = {}
  for (const key of [
    'width',
    'height',
    'left',
    'top',
    'right',
    'bottom',
    'rotate',
    'hFlip',
    'vFlip',
    'hidden',
  ] as const) {
    if (Object.hasOwn(alias, key))
      options[key] = (alias as unknown as Record<string, unknown>)[key]
  }
  return options as AliasMetadata
}

function rewriteLexiconPrefix(raw: string, prefix: string, path: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  }
  catch (error) {
    throw new IconifyContributeError('invalid-import', `无法解析 lexicon.json：${errorMessage(error)}`, path)
  }
  if (!isRecord(parsed))
    throw new IconifyContributeError('invalid-import', 'lexicon.json 根必须是 JSON 对象', path)
  return `${JSON.stringify({ ...parsed, prefix }, null, 2)}\n`
}

function validateTargetPrefix(prefix: string): string {
  const errors = validatePrefixName(prefix)
  if (errors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${prefix}" 不合法：${errors[0]}`, prefix)
  return prefix
}

function validateSourcePrefix(prefix: string): string {
  const errors = validatePrefixName(prefix)
  if (errors.length > 0)
    throw new IconifyContributeError('invalid-prefix', `prefix "${prefix}" 不合法：${errors[0]}`, prefix)
  return prefix
}

function createStage(setsRoot: string, prefix: string, copyFrom?: string): StageContext {
  mkdirSync(setsRoot, { recursive: true })
  const parent = mkdtempSync(join(setsRoot, '.iconsome-transfer-'))
  const stage = join(parent, prefix)
  mkdirSync(stage, { recursive: true })
  if (copyFrom !== undefined) {
    for (const entry of readdirSync(copyFrom))
      cpSync(join(copyFrom, entry), join(stage, entry), { recursive: true })
  }
  return {
    parent,
    stage,
    targetDir: join(setsRoot, prefix),
  }
}

function cleanupStage(ctx: StageContext): void {
  rmSync(ctx.parent, { recursive: true, force: true })
}

function finalizeStage(ctx: StageContext, displayPath: string): ReturnType<typeof buildNamespace> {
  const built = buildNamespace(ctx.stage, { displayPath })
  writeFileSync(join(ctx.stage, ICONIFY_JSON_FILENAME), built.iconifyJson)
  return built
}

function commitStage(ctx: StageContext): void {
  const targetExists = existsSync(ctx.targetDir)
  if (targetExists) {
    const backup = join(ctx.parent, 'backup')
    renameSync(ctx.targetDir, backup)
    try {
      renameSync(ctx.stage, ctx.targetDir)
    }
    catch (error) {
      renameSync(backup, ctx.targetDir)
      throw error
    }
    rmSync(ctx.parent, { recursive: true, force: true })
    return
  }
  renameSync(ctx.stage, ctx.targetDir)
  rmSync(ctx.parent, { recursive: true, force: true })
}

function writeStageSources(stage: string, sources: ReadonlyMap<string, string>): void {
  if (sources.size === 0)
    return
  const iconsDirectory = join(stage, ICONS_DIRECTORY_NAME)
  mkdirSync(iconsDirectory, { recursive: true })
  for (const [name, content] of sources)
    writeFileSync(join(iconsDirectory, `${name}.svg`), content)
}

function readStageManifest(stage: string): IconifyJSON {
  const manifestPath = join(stage, ICONIFY_JSON_FILENAME)
  const manifest = readJsonManifest(manifestPath)
  const issues = validateIconifyData(manifest, { expectedPrefix: manifest.prefix })
  if (issues.length > 0)
    throw new IconifyContributeError('invalid-manifest', issues.map(issue => `${issue.path}: ${issue.message} [${issue.code}]`).join('\n'), manifestPath)
  return manifest
}

function readJsonManifest(manifestPath: string): IconifyJSON {
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8')) as IconifyJSON
  }
  catch (error) {
    throw new IconifyContributeError('invalid-manifest', `无法解析 ${ICONIFY_JSON_FILENAME}：${errorMessage(error)}`, manifestPath)
  }
}

function readTextFile(path: string, code: 'source-not-found' | 'invalid-import', message: string): string {
  const resolved = resolve(path)
  if (!existsSync(resolved) || !statSync(resolved).isFile())
    throw new IconifyContributeError(code, message, path)
  try {
    return readFileSync(resolved, 'utf8')
  }
  catch (error) {
    throw new IconifyContributeError(code, `${message}（${errorMessage(error)}）`, path)
  }
}

function applyNamespaceError<T>(action: () => T, path: string): T {
  try {
    return action()
  }
  catch (error) {
    if (error instanceof NamespaceOperationError)
      throw new IconifyContributeError(mapNamespaceErrorCode(error.code), error.message, error.path || path)
    throw error
  }
}

function mapNamespaceErrorCode(code: NamespaceOperationError['code']): IconifyContributeError['code'] {
  switch (code) {
    case 'invalid-prefix':
    case 'invalid-icon-name':
    case 'invalid-alias':
    case 'invalid-meta':
    case 'invalid-manifest':
    case 'invalid-source':
    case 'icon-exists':
    case 'icon-conflict':
    case 'alias-conflict':
    case 'parent-not-found':
    case 'entry-not-found':
    case 'last-icon':
    case 'alias-dependency':
    case 'invalid-import':
    case 'build-failed':
      return code
    case 'invalid-body':
      return 'invalid-source'
  }
}

function normalizeTransferError(error: unknown): IconifyContributeError {
  if (error instanceof IconifyContributeError)
    return error
  if (error instanceof IconifyBuildError)
    return new IconifyContributeError('build-failed', `构建失败：${error.message}`, error.path)
  if (error instanceof NamespaceOperationError)
    return new IconifyContributeError(mapNamespaceErrorCode(error.code), error.message, error.path)
  return new IconifyContributeError('build-failed', errorMessage(error), '')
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
