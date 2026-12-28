import type { ValidationIssue } from './validate-data.ts'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { IconNormalizeError, normalizeIconSvg } from './normalize.ts'
import {
  findDuplicatePrefixes,
  ICONIFY_JSON_FILENAME,
  ICONS_DIRECTORY_NAME,
  validateIconName,
  validatePrefixName,
} from './schema.ts'
import { validateIconifyData } from './validate-data.ts'

export type { ValidateIconifyDataOptions, ValidationIssue } from './validate-data.ts'
export { validateIconifyData } from './validate-data.ts'

export interface DuplicateJsonKey {
  path: string
  key: string
}

export interface NamespaceValidationResult {
  valid: boolean
  issues: ValidationIssue[]
  prefix: string
  directory: string
  iconCount: number
  aliasCount: number
}

export interface SetsValidationResult {
  valid: boolean
  issues: ValidationIssue[]
  namespaces: NamespaceValidationResult[]
}

export interface ValidateNamespaceOptions {
  displayPath?: string
  /** Enforce outline contour style for every icon in the namespace. */
  requireContours?: boolean
}

export function validateNamespaceDirectory(directory: string, options: ValidateNamespaceOptions = {}): NamespaceValidationResult {
  const display = normalizeDisplayPath(options.displayPath ?? directory)
  const dirName = basename(resolve(directory))
  const issues: ValidationIssue[] = []
  const add = (code: string, path: string, message: string): void => {
    issues.push({ code, path, message })
  }

  if (!existsSync(directory) || !statSync(directory).isDirectory()) {
    add('missing-directory', display, '命名空间目录不存在')
    return {
      valid: false,
      issues,
      prefix: dirName,
      directory: display,
      iconCount: 0,
      aliasCount: 0,
    }
  }

  for (const error of validatePrefixName(dirName))
    add('invalid-prefix', display, `目录名 "${dirName}" 不是合法的 prefix：${error}`)

  const jsonPath = join(directory, ICONIFY_JSON_FILENAME)
  const jsonDisplay = `${display}/${ICONIFY_JSON_FILENAME}`
  if (!existsSync(jsonPath) || !statSync(jsonPath).isFile()) {
    add('missing-iconify-json', jsonDisplay, `缺少 ${ICONIFY_JSON_FILENAME}`)
    return {
      valid: false,
      issues,
      prefix: dirName,
      directory: display,
      iconCount: 0,
      aliasCount: 0,
    }
  }

  let raw: string
  try {
    raw = readFileSync(jsonPath, 'utf8')
  }
  catch (error) {
    add('read-error', jsonDisplay, `无法读取 ${ICONIFY_JSON_FILENAME}：${errorMessage(error)}`)
    return {
      valid: false,
      issues,
      prefix: dirName,
      directory: display,
      iconCount: 0,
      aliasCount: 0,
    }
  }

  let data: unknown
  try {
    data = JSON.parse(raw)
  }
  catch (error) {
    add('invalid-json', jsonDisplay, `无法解析 JSON：${errorMessage(error)}`)
    return {
      valid: false,
      issues,
      prefix: dirName,
      directory: display,
      iconCount: 0,
      aliasCount: 0,
    }
  }

  for (const duplicate of findDuplicateJsonKeys(raw))
    issues.push({ code: 'duplicate-json-key', path: jsonDisplay, message: `JSON 包含重复的键 "${duplicate.key}"（路径 ${duplicate.path}）` })

  issues.push(...validateIconifyData(data, {
    expectedPrefix: dirName,
    path: jsonDisplay,
    requireContours: options.requireContours,
  }))

  const iconCount = isRecord(data) && isRecord(data.icons)
    ? Object.keys(data.icons).length
    : 0
  const aliasCount = isRecord(data) && isRecord(data.aliases)
    ? Object.keys(data.aliases).length
    : 0

  if (isRecord(data) && isRecord(data.icons))
    validateNamespaceSources(directory, display, data, issues)

  return {
    valid: issues.length === 0,
    issues,
    prefix: dirName,
    directory: display,
    iconCount,
    aliasCount,
  }
}

export interface ValidateSetsOptions {
  displayPath?: string
  /** Enforce outline contour style for every icon in every namespace. */
  requireContours?: boolean
}

export function validateSetsRoot(setsRoot: string, options: ValidateSetsOptions = {}): SetsValidationResult {
  const display = normalizeDisplayPath(options.displayPath ?? setsRoot)
  const issues: ValidationIssue[] = []
  if (!existsSync(setsRoot) || !statSync(setsRoot).isDirectory()) {
    issues.push({ code: 'missing-directory', path: display, message: 'sets 目录不存在' })
    return { valid: false, issues, namespaces: [] }
  }

  const entries = readdirSync(setsRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .map(entry => entry.name)
    .sort()

  for (const duplicate of findDuplicatePrefixes(entries))
    issues.push({ code: 'duplicate-prefix', path: display, message: `prefix "${duplicate}" 在 sets/ 中重复出现（忽略大小写）` })

  const namespaces: NamespaceValidationResult[] = []
  for (const name of entries) {
    const namespaceDisplay = `${display}/${name}`
    const result = validateNamespaceDirectory(join(setsRoot, name), {
      displayPath: namespaceDisplay,
      requireContours: options.requireContours,
    })
    namespaces.push(result)
    issues.push(...result.issues)
  }

  return { valid: issues.length === 0, issues, namespaces }
}

/** Detects duplicate keys in a JSON document (JSON.parse silently keeps the last one). */
export function findDuplicateJsonKeys(json: string): DuplicateJsonKey[] {
  const duplicates: DuplicateJsonKey[] = []
  const length = json.length
  let pos = 0

  function skipWhitespace(): void {
    while (pos < length && /\s/.test(json.charAt(pos)))
      pos++
  }

  function parseString(): string {
    const start = pos
    pos++
    while (pos < length) {
      const ch = json.charAt(pos)
      if (ch === '\\') {
        pos += 2
        continue
      }
      if (ch === '"') {
        pos++
        return JSON.parse(json.slice(start, pos)) as string
      }
      pos++
    }
    return ''
  }

  function parseValue(path: string): void {
    skipWhitespace()
    const ch = json.charAt(pos)
    if (ch === '{') {
      parseObject(path)
    }
    else if (ch === '[') {
      parseArray(path)
    }
    else if (ch === '"') {
      parseString()
    }
    else {
      while (pos < length && !/[\s,}\]]/.test(json.charAt(pos)))
        pos++
    }
  }

  function parseObject(path: string): void {
    pos++
    skipWhitespace()
    if (json.charAt(pos) === '}') {
      pos++
      return
    }
    const keys = new Set<string>()
    while (pos < length) {
      skipWhitespace()
      const key = parseString()
      if (keys.has(key))
        duplicates.push({ path, key })
      keys.add(key)
      skipWhitespace()
      if (json.charAt(pos) === ':')
        pos++
      parseValue(`${path}.${key}`)
      skipWhitespace()
      const ch = json.charAt(pos)
      if (ch === ',') {
        pos++
        continue
      }
      if (ch === '}') {
        pos++
        break
      }
      break
    }
  }

  function parseArray(path: string): void {
    pos++
    skipWhitespace()
    if (json.charAt(pos) === ']') {
      pos++
      return
    }
    let index = 0
    while (pos < length) {
      parseValue(`${path}[${index}]`)
      index++
      skipWhitespace()
      const ch = json.charAt(pos)
      if (ch === ',') {
        pos++
        continue
      }
      if (ch === ']') {
        pos++
        break
      }
      break
    }
  }

  try {
    parseValue('$')
  }
  catch {
    return duplicates
  }
  return duplicates.sort((a, b) => a.path === b.path
    ? a.key.localeCompare(b.key)
    : a.path.localeCompare(b.path))
}

function validateNamespaceSources(
  directory: string,
  display: string,
  data: Record<string, unknown>,
  issues: ValidationIssue[],
): void {
  const icons = data.icons
  if (!isRecord(icons))
    return
  const iconsDirectory = join(directory, ICONS_DIRECTORY_NAME)
  const iconsDirectoryDisplay = `${display}/${ICONS_DIRECTORY_NAME}`
  const add = (code: string, path: string, message: string): void => {
    issues.push({ code, path, message })
  }

  let iconsDirectoryExists = false
  const svgFiles = new Set<string>()
  if (!existsSync(iconsDirectory) || !statSync(iconsDirectory).isDirectory()) {
    add('missing-icons-directory', iconsDirectoryDisplay, `缺少 ${ICONS_DIRECTORY_NAME}/ 目录`)
  }
  else {
    iconsDirectoryExists = true
    const entries = readdirSync(iconsDirectory, { withFileTypes: true })
      .filter(entry => !entry.name.startsWith('.'))
      .map(entry => entry.name)
      .sort()
    const lowerNames = new Map<string, string[]>()
    for (const entry of entries) {
      const fullPath = join(iconsDirectory, entry)
      if (!statSync(fullPath).isFile() || !entry.toLowerCase().endsWith('.svg')) {
        add('unexpected-icons-entry', `${iconsDirectoryDisplay}/${entry}`, 'icons/ 目录只允许 .svg 图标源文件')
        continue
      }
      svgFiles.add(entry)
      const lower = entry.toLowerCase()
      const list = lowerNames.get(lower) ?? []
      list.push(entry)
      lowerNames.set(lower, list)
    }
    for (const list of lowerNames.values()) {
      if (list.length > 1)
        add('duplicate-source-file', iconsDirectoryDisplay, `存在重复的源文件名（忽略大小写）：${list.join(', ')}`)
    }

    for (const file of svgFiles) {
      const name = file.slice(0, -'.svg'.length)
      if (validateIconName(name).length > 0)
        continue
      if (Object.hasOwn(icons, name))
        continue
      if (isRecord(data.aliases) && Object.hasOwn(data.aliases, name))
        add('alias-source-file', `${iconsDirectoryDisplay}/${file}`, `alias "${name}" 不应有独立源文件`)
      else
        add('orphan-source', `${iconsDirectoryDisplay}/${file}`, `源文件没有对应的 icons["${name}"] 条目`)
    }
  }

  const namespaceWidth = typeof data.width === 'number'
    ? data.width
    : undefined
  const namespaceHeight = typeof data.height === 'number'
    ? data.height
    : undefined

  for (const [name, icon] of Object.entries(icons)) {
    if (validateIconName(name).length > 0)
      continue
    const sourceFile = `${name}.svg`
    const sourceDisplay = `${iconsDirectoryDisplay}/${sourceFile}`
    if (!iconsDirectoryExists || !svgFiles.has(sourceFile)) {
      if (iconsDirectoryExists)
        add('missing-source', sourceDisplay, `缺少图标源文件 icons/${sourceFile}`)
      continue
    }
    let source: string
    try {
      source = readFileSync(join(iconsDirectory, sourceFile), 'utf8')
    }
    catch (error) {
      add('read-error', sourceDisplay, `无法读取源文件：${errorMessage(error)}`)
      continue
    }
    let normalized: ReturnType<typeof normalizeIconSvg>
    try {
      normalized = normalizeIconSvg(source)
    }
    catch (error) {
      if (error instanceof IconNormalizeError) {
        add('invalid-source', sourceDisplay, `源文件规范化失败：${error.message}`)
        continue
      }
      throw error
    }

    if (!isRecord(icon))
      continue
    if (typeof icon.body === 'string' && icon.body.trim() !== '' && icon.body !== normalized.body)
      add('body-mismatch', `${display}/${ICONIFY_JSON_FILENAME}#icons.${name}.body`, `body 与 ${sourceDisplay} 的规范化结果不一致`)

    const iconWidth = typeof icon.width === 'number' && Number.isFinite(icon.width)
      ? icon.width
      : undefined
    const iconHeight = typeof icon.height === 'number' && Number.isFinite(icon.height)
      ? icon.height
      : undefined
    const effectiveWidth = iconWidth ?? namespaceWidth
    const effectiveHeight = iconHeight ?? namespaceHeight
    if (effectiveWidth !== undefined && Math.abs(effectiveWidth - normalized.width) > 1e-6)
      add('size-mismatch', `${display}/${ICONIFY_JSON_FILENAME}#icons.${name}`, `图标宽度 ${effectiveWidth} 与源文件 viewBox 宽度 ${normalized.width} 不一致`)
    if (effectiveHeight !== undefined && Math.abs(effectiveHeight - normalized.height) > 1e-6)
      add('size-mismatch', `${display}/${ICONIFY_JSON_FILENAME}#icons.${name}`, `图标高度 ${effectiveHeight} 与源文件 viewBox 高度 ${normalized.height} 不一致`)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeDisplayPath(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '')
  return normalized || '.'
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
