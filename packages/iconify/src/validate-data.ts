import type { SvgElement } from '@iconsome/svg'
import { CANONICAL_PATH_ATTRIBUTE_SET, hasClosedSubpaths, inspectPathContours, parsePathData, parseSvg } from '@iconsome/svg'
import { normalizedIconToSvg } from './normalize.ts'
import { findIconNameConflicts, ICONIFY_JSON_FILENAME, validateIconName, validatePrefixName } from './schema.ts'

export interface ValidationIssue {
  code: string
  path: string
  message: string
}

export interface DuplicateJsonKey {
  path: string
  key: string
}

export interface ValidateIconifyDataOptions {
  /** Directory name that `prefix` must match. */
  expectedPrefix?: string
  /** Display path prefix for issue locations (defaults to `iconify.json`). */
  path?: string
  /** Enforce outline contour style (no stroke, filled geometry, closed nonzero-wound subpaths). */
  requireContours?: boolean
}

const TOP_LEVEL_FIELDS = new Set([
  'prefix',
  'info',
  'icons',
  'aliases',
  'width',
  'height',
  'left',
  'top',
  'right',
  'bottom',
  'rotate',
  'hFlip',
  'vFlip',
])

const ICON_FIELDS = new Set([
  'body',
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
])

const ALIAS_FIELDS = new Set([
  'parent',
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
])

/** Pure Iconify icon set data validation (no filesystem access; safe for browser bundles). */
export function validateIconifyData(data: unknown, options: ValidateIconifyDataOptions = {}): ValidationIssue[] {
  const base = options.path ?? ICONIFY_JSON_FILENAME
  const issues: ValidationIssue[] = []
  const add = (code: string, location: string, message: string): void => {
    issues.push({
      code,
      path: location
        ? `${base}#${location}`
        : base,
      message,
    })
  }

  if (!isRecord(data)) {
    add('invalid-json', '', '根必须是 JSON 对象')
    return issues
  }

  for (const key of Object.keys(data)) {
    if (!TOP_LEVEL_FIELDS.has(key))
      add('unknown-field', key, `未知的顶层字段 "${key}"`)
  }

  const prefix = data.prefix
  if (typeof prefix !== 'string') {
    add('invalid-prefix', 'prefix', 'prefix 必须是字符串')
  }
  else {
    for (const error of validatePrefixName(prefix))
      add('invalid-prefix', 'prefix', error)
    if (options.expectedPrefix && prefix !== options.expectedPrefix)
      add('prefix-mismatch', 'prefix', `prefix "${prefix}" 必须与目录名 "${options.expectedPrefix}" 一致`)
  }

  validateRequiredDimension(data, 'width', add)
  validateRequiredDimension(data, 'height', add)
  for (const key of [
    'left',
    'top',
    'right',
    'bottom',
    'rotate',
  ])
    validateOptionalNumber(data, key, add, `#${key}`)
  for (const key of ['hFlip', 'vFlip'])
    validateOptionalBoolean(data, key, add, `#${key}`)

  validateInfo(data, add)

  const icons = data.icons
  if (!isRecord(icons)) {
    add('missing-icons', 'icons', 'icons 必须是对象且至少包含 1 个图标')
  }
  else {
    const iconNames = Object.keys(icons)
    if (iconNames.length === 0)
      add('empty-icons', 'icons', 'icons 至少需要包含 1 个图标')
    for (const name of iconNames) {
      const location = `icons.${name}`
      for (const error of validateIconName(name))
        add('invalid-icon-name', location, error)
      const icon = icons[name]
      if (!isRecord(icon)) {
        add('invalid-icon', location, '图标条目必须是对象')
        continue
      }
      validateIconBody(icon, location, data, add, options.requireContours === true)
      validateDimensions(icon, location, add, ICON_FIELDS)
    }
  }

  if (data.aliases !== undefined) {
    if (!isRecord(data.aliases)) {
      add('invalid-aliases', 'aliases', 'aliases 必须是对象')
    }
    else {
      const aliases = data.aliases
      const conflicts = isRecord(icons)
        ? findIconNameConflicts(icons, aliases)
        : []
      for (const name of conflicts) {
        add('duplicate-name', `aliases.${name}`, `名称 "${name}" 同时出现在 icons 与 aliases 中`)
      }
      for (const name of Object.keys(aliases)) {
        const location = `aliases.${name}`
        for (const error of validateIconName(name))
          add('invalid-icon-name', location, error)
        const alias = aliases[name]
        if (!isRecord(alias)) {
          add('invalid-alias', location, 'alias 条目必须是对象')
          continue
        }
        for (const key of Object.keys(alias)) {
          if (!ALIAS_FIELDS.has(key))
            add('unknown-field', `${location}.${key}`, `alias 包含未知字段 "${key}"`)
        }
        if ('body' in alias)
          add('invalid-alias', `${location}.body`, 'alias 不应包含 body')
        if (typeof alias.parent !== 'string' || alias.parent.trim() === '') {
          add('invalid-alias-parent', `${location}.parent`, 'alias 必须包含非空字符串 parent')
        }
        else if (!isRecord(icons) || !Object.hasOwn(icons, alias.parent)) {
          add('invalid-alias-parent', `${location}.parent`, `alias 引用的 parent "${alias.parent}" 不存在于 icons 中`)
        }
        validateDimensions(alias, location, add, ALIAS_FIELDS)
      }
    }
  }

  const info = isRecord(data.info)
    ? data.info
    : null
  if (info && typeof info.total === 'number' && Number.isInteger(info.total) && info.total >= 0 && isRecord(icons)) {
    const aliasCount = isRecord(data.aliases)
      ? Object.keys(data.aliases).length
      : 0
    const actual = Object.keys(icons).length + aliasCount
    if (info.total !== actual)
      add('info-total-mismatch', 'info.total', `info.total 为 ${info.total}，与实际图标 + 别名数量 ${actual} 不一致`)
  }

  return issues
}

type AddIssue = (code: string, location: string, message: string) => void

function validateIconBody(
  icon: Record<string, unknown>,
  location: string,
  data: Record<string, unknown>,
  add: AddIssue,
  requireContours = false,
): void {
  for (const key of Object.keys(icon)) {
    if (!ICON_FIELDS.has(key))
      add('unknown-field', `${location}.${key}`, `图标包含未知字段 "${key}"`)
  }
  const body = icon.body
  if (typeof body !== 'string' || body.trim() === '') {
    add('empty-body', `${location}.body`, '图标 body 不能为空')
    return
  }
  if (/^\s*<svg[\s>]/i.test(body))
    add('invalid-body', `${location}.body`, 'body 不应包含外层 <svg> 标签')
  if (/<script[\s>]/i.test(body) || /<foreignObject[\s>]/i.test(body) || /\son[a-z]+\s*=/i.test(body) || /javascript:/i.test(body))
    add('unsafe-body', `${location}.body`, 'body 包含不安全内容（script / foreignObject / 事件属性 / javascript:）')

  const width = typeof icon.width === 'number' && icon.width > 0
    ? icon.width
    : typeof data.width === 'number' && data.width > 0
      ? data.width
      : 24
  const height = typeof icon.height === 'number' && icon.height > 0
    ? icon.height
    : typeof data.height === 'number' && data.height > 0
      ? data.height
      : 24
  let parsed
  try {
    parsed = parseSvg(normalizedIconToSvg({ body, width, height }))
  }
  catch (error) {
    add('invalid-body', `${location}.body`, `body 不是合法的 SVG 标记：${errorMessage(error)}`)
    return
  }
  const root = parsed.children.find((node): node is SvgElement => node.type === 'element')
  if (!root)
    return
  for (const node of root.children) {
    if (node.type === 'text' && node.value.trim() === '')
      continue
    if (node.type !== 'element') {
      add('invalid-body', `${location}.body`, 'body 只能包含 <path> 元素')
      continue
    }
    if (node.name.toLowerCase() !== 'path') {
      add('non-path-body', `${location}.body`, `body 只能包含 <path> 元素，发现 <${node.name}>`)
      continue
    }
    if (node.children.length > 0) {
      add('invalid-body', `${location}.body`, '<path> 不能包含子节点')
    }
    for (const attr of node.attributes) {
      if (!CANONICAL_PATH_ATTRIBUTE_SET.has(attr.name))
        add('unsupported-body-attribute', `${location}.body`, `<path> 包含不支持的属性 "${attr.name}"`)
    }
    const d = node.attributes.find(attr => attr.name === 'd')?.value
    if (!d || d.trim() === '') {
      add('invalid-path', `${location}.body`, '<path> 缺少非空 d 属性')
      continue
    }
    try {
      parsePathData(d)
    }
    catch (error) {
      add('invalid-path', `${location}.body`, `<path d> 不是合法的路径数据：${errorMessage(error)}`)
      continue
    }
    if (requireContours)
      validateContourPath(node.attributes, d, `${location}.body`, add)
  }
}

function validateContourPath(
  attributes: ReadonlyArray<{ name: string, value: string }>,
  d: string,
  location: string,
  add: AddIssue,
): void {
  for (const attr of attributes) {
    if (attr.name === 'stroke' || attr.name.startsWith('stroke-'))
      add('stroke-not-allowed', location, `轮廓策略不允许描边属性 "${attr.name}"`)
  }
  const fill = attributes.find(attr => attr.name === 'fill')?.value?.trim().toLowerCase()
  if (fill === 'none' || fill === 'transparent')
    add('fill-none-not-allowed', location, '轮廓策略要求填充几何（不允许 fill="none" / transparent）')
  const fillRule = attributes.find(attr => attr.name === 'fill-rule')?.value?.trim().toLowerCase()
  if (fillRule !== undefined && fillRule !== 'nonzero')
    add('fill-rule-not-allowed', location, '轮廓策略要求 nonzero 填充规则（evenodd 请归一化为 nonzero 绕向）')
  if (!hasClosedSubpaths(d)) {
    add('open-contour', location, '轮廓策略要求所有子路径闭合（以 Z 结束）')
    return
  }
  const info = inspectPathContours(d)
  const miswound = info.rings.some(ring => ring.orientation !== (ring.isHole
    ? 'counter-clockwise'
    : 'clockwise'))
  if (miswound)
    add('contour-winding', location, '轮廓策略要求 nonzero 绕向：外轮廓顺时针、孔洞逆时针')
}

function validateDimensions(
  entry: Record<string, unknown>,
  location: string,
  add: AddIssue,
  allowedFields: Set<string>,
): void {
  for (const key of ['width', 'height']) {
    if (key in entry) {
      const value = entry[key]
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
        add('invalid-size', `${location}.${key}`, `${key} 必须是大于 0 的数字`)
    }
  }
  for (const key of [
    'left',
    'top',
    'right',
    'bottom',
    'rotate',
  ]) {
    if (key in entry)
      validateOptionalNumber(entry, key, add, `${location}.${key}`)
  }
  for (const key of ['hFlip', 'vFlip', 'hidden']) {
    if (key in entry)
      validateOptionalBoolean(entry, key, add, `${location}.${key}`)
  }
  void allowedFields
}

function validateInfo(data: Record<string, unknown>, add: AddIssue): void {
  if (!('info' in data) || data.info === undefined)
    return
  const info = data.info
  if (!isRecord(info)) {
    add('invalid-info', 'info', 'info 必须是对象')
    return
  }
  if (typeof info.name !== 'string' || info.name.trim() === '')
    add('invalid-info', 'info.name', 'info.name 必须是非空字符串')
  if (info.palette !== undefined && typeof info.palette !== 'boolean' && info.palette !== 'only')
    add('invalid-info', 'info.palette', 'info.palette 只能是 boolean 或 "only"')
  if (info.total !== undefined && (typeof info.total !== 'number' || !Number.isInteger(info.total) || info.total < 0))
    add('invalid-info', 'info.total', 'info.total 必须是非负整数')
  if (info.height !== undefined) {
    const heights = Array.isArray(info.height)
      ? info.height
      : [info.height]
    if (heights.length === 0 || heights.some(height => typeof height !== 'number' || !Number.isFinite(height) || height <= 0))
      add('invalid-info', 'info.height', 'info.height 必须是大于 0 的数字或非空正数数组')
  }
  if (info.tags !== undefined) {
    if (!Array.isArray(info.tags) || info.tags.some(tag => typeof tag !== 'string')) {
      add('invalid-info', 'info.tags', 'info.tags 必须是字符串数组')
    }
    else {
      const normalized = info.tags.map(tag => tag.trim().toLowerCase())
      if (normalized.includes(''))
        add('invalid-info', 'info.tags', 'info.tags 不能包含空标签')
      if (new Set(normalized).size !== normalized.length)
        add('duplicate-info-tag', 'info.tags', 'info.tags 包含重复标签')
    }
  }
  if (info.samples !== undefined) {
    if (!Array.isArray(info.samples) || info.samples.some(sample => typeof sample !== 'string'))
      add('invalid-info', 'info.samples', 'info.samples 必须是字符串数组')
    else if (info.samples.some(sample => sample.trim() === ''))
      add('invalid-info', 'info.samples', 'info.samples 不能包含空字符串')
  }
  if (info.version !== undefined && (typeof info.version !== 'string' || info.version.trim() === ''))
    add('invalid-info', 'info.version', 'info.version 必须是非空字符串')
  if (info.category !== undefined && (typeof info.category !== 'string' || info.category.trim() === ''))
    add('invalid-info', 'info.category', 'info.category 必须是非空字符串')
  validateInfoPeople(info.author, 'info.author', add)
  validateInfoLicenses(info.license, 'info.license', add)
}

function validateInfoPeople(value: unknown, location: string, add: AddIssue): void {
  if (value === undefined)
    return
  const people = Array.isArray(value)
    ? value
    : [value]
  if (people.some(person => !isRecord(person) || typeof person.name !== 'string' || person.name.trim() === '')) {
    add('invalid-info', location, `${location} 必须是包含 name 的对象或对象数组`)
    return
  }
  for (const person of people) {
    if (!isRecord(person))
      continue
    if (person.url !== undefined && typeof person.url !== 'string')
      add('invalid-info', `${location}.url`, `${location}.url 必须是字符串`)
    if (person.email !== undefined && typeof person.email !== 'string')
      add('invalid-info', `${location}.email`, `${location}.email 必须是字符串`)
  }
}

function validateInfoLicenses(value: unknown, location: string, add: AddIssue): void {
  if (value === undefined)
    return
  const licenses = Array.isArray(value)
    ? value
    : [value]
  if (licenses.some(license => !isRecord(license) || typeof license.title !== 'string' || license.title.trim() === '')) {
    add('invalid-info', location, `${location} 必须是包含 title 的对象或对象数组`)
    return
  }
  for (const license of licenses) {
    if (!isRecord(license))
      continue
    if (license.spdx !== undefined && typeof license.spdx !== 'string')
      add('invalid-info', `${location}.spdx`, `${location}.spdx 必须是字符串`)
    if (license.url !== undefined && typeof license.url !== 'string')
      add('invalid-info', `${location}.url`, `${location}.url 必须是字符串`)
  }
}

function validateRequiredDimension(data: Record<string, unknown>, key: 'width' | 'height', add: AddIssue): void {
  const value = data[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    add('invalid-size', key, `${key} 必须是大于 0 的数字（本地规范要求显式声明）`)
}

function validateOptionalNumber(data: Record<string, unknown>, key: string, add: AddIssue, location: string): void {
  if (data[key] === undefined)
    return
  const value = data[key]
  if (typeof value !== 'number' || !Number.isFinite(value))
    add('invalid-number', location, `${key} 必须是有效数字`)
}

function validateOptionalBoolean(data: Record<string, unknown>, key: string, add: AddIssue, location: string): void {
  if (data[key] === undefined)
    return
  if (typeof data[key] !== 'boolean')
    add('invalid-boolean', location, `${key} 必须是 boolean`)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
