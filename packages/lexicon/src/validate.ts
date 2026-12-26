import type { NamespaceLexicon } from './schema.ts'
import {
  isLexiconAnchor,
  isLexiconRole,
  LEXICON_ANCHORS,
  LEXICON_GLYPH_NAME_PATTERN,
  LEXICON_LOCALE_PATTERN,
  LEXICON_PREFIX_PATTERN,
  LEXICON_REFERENCE_PATTERN,
  LEXICON_ROLES,
  LEXICON_SENSE_ID_PATTERN,
} from './schema.ts'

export interface LexiconValidationIssue {
  code: string
  path: string
  message: string
}

export interface ValidateLexiconOptions {
  /** Expected directory/namespace prefix. */
  expectedPrefix?: string
  /** Known glyph names (icons + aliases) in this namespace; lexicon keys must exist when provided. */
  validGlyphs?: ReadonlySet<string>
}

const TOP_LEVEL_FIELDS = new Set(['prefix', 'version', 'glyphs'])
const GLYPH_FIELDS = new Set([
  'senses',
  'roles',
  'anchors',
  'related',
])
const SENSE_FIELDS = new Set([
  'id',
  'labels',
  'description',
  'roles',
  'tags',
  'related',
])

export function validateNamespaceLexicon(data: unknown, options: ValidateLexiconOptions = {}): LexiconValidationIssue[] {
  const issues: LexiconValidationIssue[] = []
  const add = (code: string, path: string, message: string): void => {
    issues.push({ code, path, message })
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
  if (typeof prefix !== 'string' || !LEXICON_PREFIX_PATTERN.test(prefix)) {
    add('invalid-prefix', 'prefix', 'prefix 必须是小写字母、数字与单连字符组成的合法命名空间前缀')
  }
  else if (options.expectedPrefix && prefix !== options.expectedPrefix) {
    add('prefix-mismatch', 'prefix', `prefix "${prefix}" 必须与目录名 "${options.expectedPrefix}" 一致`)
  }

  if (data.version !== undefined && (typeof data.version !== 'string' || data.version.trim() === ''))
    add('invalid-version', 'version', 'version 必须是非空字符串')

  const glyphs = data.glyphs
  if (!isRecord(glyphs)) {
    add('missing-glyphs', 'glyphs', 'glyphs 必须是对象')
    return issues
  }
  const glyphNames = Object.keys(glyphs)
  if (glyphNames.length === 0)
    add('empty-glyphs', 'glyphs', 'glyphs 至少需要包含 1 个字形条目')

  for (const glyphName of glyphNames) {
    const location = `glyphs.${glyphName}`
    if (!LEXICON_GLYPH_NAME_PATTERN.test(glyphName))
      add('invalid-glyph-name', location, `字形名 "${glyphName}" 不合法`)
    if (options.validGlyphs && !options.validGlyphs.has(glyphName))
      add('unknown-glyph', location, `字形 "${glyphName}" 不存在于当前命名空间的 icons/aliases 中`)
    const glyph = glyphs[glyphName]
    if (!isRecord(glyph)) {
      add('invalid-glyph', location, '字形条目必须是对象')
      continue
    }
    validateGlyph(glyph, location, add)
  }
  return issues
}

function validateGlyph(
  glyph: Record<string, unknown>,
  location: string,
  add: (code: string, path: string, message: string) => void,
): void {
  for (const key of Object.keys(glyph)) {
    if (!GLYPH_FIELDS.has(key))
      add('unknown-field', `${location}.${key}`, `字形条目包含未知字段 "${key}"`)
  }
  const senses = glyph.senses
  if (!Array.isArray(senses)) {
    add('missing-senses', `${location}.senses`, 'senses 必须是数组')
  }
  else if (senses.length === 0) {
    add('empty-senses', `${location}.senses`, 'senses 至少需要包含 1 个语义义项')
  }
  else {
    const seenIds = new Set<string>()
    senses.forEach((sense, index) => {
      validateSense(sense, `${location}.senses[${index}]`, add, seenIds)
    })
  }
  validateRoles(glyph.roles, `${location}.roles`, add)
  validateAnchors(glyph.anchors, `${location}.anchors`, add)
  validateRelated(glyph.related, `${location}.related`, add)
}

function validateSense(
  sense: unknown,
  location: string,
  add: (code: string, path: string, message: string) => void,
  seenIds: Set<string>,
): void {
  if (!isRecord(sense)) {
    add('invalid-sense', location, '语义义项必须是对象')
    return
  }
  for (const key of Object.keys(sense)) {
    if (!SENSE_FIELDS.has(key))
      add('unknown-field', `${location}.${key}`, `语义义项包含未知字段 "${key}"`)
  }
  if (typeof sense.id !== 'string' || !LEXICON_SENSE_ID_PATTERN.test(sense.id)) {
    add('invalid-sense-id', `${location}.id`, '语义 id 必须是小写字母/数字与 . _ - 组成的稳定标识')
  }
  else if (sense.id.length > 96) {
    add('invalid-sense-id', `${location}.id`, '语义 id 长度不能超过 96')
  }
  else if (seenIds.has(sense.id)) {
    add('duplicate-sense-id', `${location}.id`, `同一字形下语义 id "${sense.id}" 重复`)
  }
  else {
    seenIds.add(sense.id)
  }

  const labels = sense.labels
  if (!isRecord(labels) || Object.keys(labels).length === 0) {
    add('invalid-labels', `${location}.labels`, 'labels 必须是非空对象（locale → 文本）')
  }
  else {
    for (const [locale, value] of Object.entries(labels)) {
      if (!LEXICON_LOCALE_PATTERN.test(locale))
        add('invalid-label-locale', `${location}.labels.${locale}`, `无效的语言代码 "${locale}"`)
      if (typeof value !== 'string' || value.trim() === '' || value.length > 120)
        add('invalid-label', `${location}.labels.${locale}`, '标签文本必须是非空字符串且不超过 120 字符')
    }
  }

  if (sense.description !== undefined && (typeof sense.description !== 'string' || sense.description.trim() === '' || sense.description.length > 280))
    add('invalid-description', `${location}.description`, 'description 必须是非空字符串且不超过 280 字符')
  validateRoles(sense.roles, `${location}.roles`, add)
  validateTags(sense.tags, `${location}.tags`, add)
  validateRelated(sense.related, `${location}.related`, add)
}

function validateRoles(value: unknown, location: string, add: (code: string, path: string, message: string) => void): void {
  if (value === undefined)
    return
  if (!Array.isArray(value)) {
    add('invalid-role', location, 'roles 必须是数组')
    return
  }
  const seen = new Set<string>()
  for (const role of value) {
    if (!isLexiconRole(role)) {
      add('invalid-role', location, `无效的角色；允许值：${LEXICON_ROLES.join(' / ')}`)
      continue
    }
    if (seen.has(role))
      add('duplicate-role', location, `角色 "${role}" 重复`)
    seen.add(role)
  }
}

function validateAnchors(value: unknown, location: string, add: (code: string, path: string, message: string) => void): void {
  if (value === undefined)
    return
  if (!Array.isArray(value)) {
    add('invalid-anchor', location, 'anchors 必须是数组')
    return
  }
  const seen = new Set<string>()
  for (const anchor of value) {
    if (!isLexiconAnchor(anchor)) {
      add('invalid-anchor', location, `无效锚点；允许值：${LEXICON_ANCHORS.join(' / ')}`)
      continue
    }
    if (seen.has(anchor))
      add('duplicate-anchor', location, `锚点 "${anchor}" 重复`)
    seen.add(anchor)
  }
}

function validateTags(value: unknown, location: string, add: (code: string, path: string, message: string) => void): void {
  if (value === undefined)
    return
  if (!Array.isArray(value)) {
    add('invalid-tags', location, 'tags 必须是数组')
    return
  }
  const seen = new Set<string>()
  for (const tag of value) {
    if (typeof tag !== 'string' || tag.trim() === '' || tag.length > 64) {
      add('invalid-tag', location, 'tag 必须是非空字符串且不超过 64 字符')
      continue
    }
    const key = tag.trim().toLowerCase()
    if (seen.has(key)) {
      add('duplicate-tag', location, `tag "${tag}" 重复`)
      continue
    }
    seen.add(key)
  }
}

function validateRelated(value: unknown, location: string, add: (code: string, path: string, message: string) => void): void {
  if (value === undefined)
    return
  if (!Array.isArray(value)) {
    add('invalid-related', location, 'related 必须是数组')
    return
  }
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string' || (item.trim() === '') || (item.length > 120)) {
      add('invalid-related', location, 'related 条目必须是非空字符串且不超过 120 字符')
      continue
    }
    const valid = LEXICON_SENSE_ID_PATTERN.test(item) || LEXICON_REFERENCE_PATTERN.test(item)
    if (!valid) {
      add('invalid-related', location, `related 条目 "${item}" 必须是语义 id 或 prefix:name 引用`)
      continue
    }
    if (seen.has(item))
      add('duplicate-related', location, `related 条目 "${item}" 重复`)
    seen.add(item)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function assertValidNamespaceLexicon(data: unknown, options: ValidateLexiconOptions = {}): NamespaceLexicon {
  const issues = validateNamespaceLexicon(data, options)
  if (issues.length > 0)
    throw new LexiconValidationError(issues)
  return data as NamespaceLexicon
}

export class LexiconValidationError extends Error {
  readonly issues: LexiconValidationIssue[]

  constructor(issues: LexiconValidationIssue[], message?: string) {
    super(message ?? `语义词典校验失败：${issues.map(issue => `${issue.path}: ${issue.message}`).join('; ')}`)
    this.name = 'LexiconValidationError'
    this.issues = issues
  }
}
