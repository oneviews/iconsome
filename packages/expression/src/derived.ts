import type { IconifyJSON } from '@iconsome/iconify/schema'
import type { LexiconGlyph, NamespaceLexicon } from '@iconsome/lexicon'
import type { NamespaceRegistry, ReferenceSnapshot } from '@iconsome/weave'
import type { ExpressionNode } from './ast.ts'
import type { EvaluatedExpression, EvaluateExpressionOptions, ReferenceDrift } from './evaluator.ts'
import { validateIconName, validatePrefixName } from '@iconsome/iconify/schema'
import { validateNamespaceLexicon } from '@iconsome/lexicon'
import { CANONICAL_PATH_ATTRIBUTE_SET, getRootElement, parsePathData, parseSvg } from '@iconsome/svg'
import { NamespaceRegistry as Registry, WeaveReferenceError } from '@iconsome/weave'
import { stableHash } from './cache.ts'
import { diffExpressionReferences, evaluateExpression } from './evaluator.ts'
import { parseExpression } from './parser.ts'

export const DERIVED_MANIFEST_FORMAT = 'iconsome-derived' as const
export const DERIVED_MANIFEST_VERSION = 1 as const
export const DEFAULT_DERIVED_PREFIX = 'derived' as const

export type DerivedGlyphErrorCode
  = | 'exists'
    | 'invalid-body'
    | 'invalid-dependencies'
    | 'invalid-manifest'
    | 'invalid-name'
    | 'invalid-references'
    | 'invalid-semantics'
    | 'not-found'

export class DerivedGlyphError extends Error {
  readonly code: DerivedGlyphErrorCode

  constructor(code: DerivedGlyphErrorCode, message: string) {
    super(message)
    this.name = 'DerivedGlyphError'
    this.code = code
  }
}

export interface DerivedDependency {
  reference: string
  kind: 'base' | 'derived'
  /** Base namespace version or derived expression hash captured at save time. */
  version: string | null
}

export interface DerivedGlyphRecord {
  /** Full `prefix:name` reference. */
  reference: string
  /** Canonical expression string. */
  expression: string
  /** Evaluated canonical path-only inner SVG body. */
  body: string
  /** Standalone SVG document snapshot. */
  svg: string
  width: number
  height: number
  /** Base namespace/glyph snapshots captured during evaluation. */
  references: ReferenceSnapshot[]
  /** All direct references including derived glyph dependencies. */
  dependencies: DerivedDependency[]
  /** Optional semantic lexicon record. */
  semantics?: LexiconGlyph
}

export interface DerivedManifest {
  format: typeof DERIVED_MANIFEST_FORMAT
  formatVersion: typeof DERIVED_MANIFEST_VERSION
  prefix: string
  /** Deterministic content hash version written by the registry. */
  version?: string
  glyphs: Record<string, DerivedGlyphRecord>
}

export interface RegisterDerivedOptions extends EvaluateExpressionOptions {
  overwrite?: boolean
  semantics?: LexiconGlyph
}

export interface DerivedDerivedDrift {
  reference: string
  expected: string | null
  actual: string | null
}

export interface DerivedDriftReport {
  reference: string
  stale: boolean
  base: ReferenceDrift[]
  derived: DerivedDerivedDrift[]
  errors: string[]
}

export interface DerivedDriftOptions {
  registry?: NamespaceRegistry
  namespaces?: readonly IconifyJSON[]
  lexicons?: readonly NamespaceLexicon[]
  derived?: DerivedRegistry
}

export interface DerivedIconifyOptions {
  prefix?: string
  name?: string
  version?: string
  category?: string
  tags?: string[]
  width?: number
  height?: number
}

const RECORD_FIELDS = new Set([
  'reference',
  'expression',
  'body',
  'svg',
  'width',
  'height',
  'references',
  'dependencies',
  'semantics',
])

/** Registry of derived glyphs: canonical expression + evaluated path-only snapshot + dependency versions. */
export class DerivedRegistry {
  readonly prefix: string
  private readonly records = new Map<string, DerivedGlyphRecord>()

  constructor(prefix: string = DEFAULT_DERIVED_PREFIX) {
    const errors = validatePrefixName(prefix)
    if (errors.length > 0)
      throw new DerivedGlyphError('invalid-manifest', `派生字命名空间 prefix "${prefix}" 不合法：${errors[0]}`)
    this.prefix = prefix
  }

  static fromManifest(data: unknown): DerivedRegistry {
    const errors = validateDerivedManifest(data)
    if (errors.length > 0)
      throw new DerivedGlyphError('invalid-manifest', `派生字清单不合法：${errors.join('; ')}`)
    const manifest = data as DerivedManifest
    const registry = new DerivedRegistry(manifest.prefix)
    for (const [name, record] of Object.entries(manifest.glyphs))
      registry.records.set(name, cloneRecord(record))
    return registry
  }

  get size(): number {
    return this.records.size
  }

  list(): DerivedGlyphRecord[] {
    return [
      ...this.records.values(),
    ].sort((a, b) => a.reference.localeCompare(b.reference))
  }

  names(): string[] {
    return [
      ...this.records.keys(),
    ].sort((a, b) => a.localeCompare(b))
  }

  record(nameOrReference: string): DerivedGlyphRecord | undefined {
    const name = nameOrReference.includes(':')
      ? (nameOrReference.startsWith(`${this.prefix}:`)
          ? nameOrReference.slice(this.prefix.length + 1)
          : null)
      : nameOrReference
    return name === null
      ? undefined
      : this.records.get(name)
  }

  definitions(): Record<string, string> {
    const definitions: Record<string, string> = {}
    for (const record of this.list())
      definitions[record.reference] = record.expression
    return definitions
  }

  evaluate(source: string | ExpressionNode, options: EvaluateExpressionOptions = {}): EvaluatedExpression {
    return evaluateExpression(source, {
      ...options,
      lexicons: this.mergeLexicons(options.lexicons),
      definitions: {
        ...this.definitions(),
        ...options.definitions,
      },
    })
  }

  private mergeLexicons(lexicons: readonly NamespaceLexicon[] = []): readonly NamespaceLexicon[] {
    const lexicon = this.toLexicon()
    return lexicon
      ? [...lexicons, lexicon]
      : lexicons
  }

  register(name: string, expression: string, options: RegisterDerivedOptions = {}): DerivedGlyphRecord {
    const nameErrors = validateIconName(name)
    if (nameErrors.length > 0)
      throw new DerivedGlyphError('invalid-name', `派生字名称 "${name}" 不合法：${nameErrors[0]}`)
    const { overwrite = false, semantics, definitions, ...evaluationOptions } = options
    if (this.records.has(name) && !overwrite)
      throw new DerivedGlyphError('exists', `派生字 ${this.prefix}:${name} 已存在（使用 overwrite 覆盖）`)
    if (semantics !== undefined)
      assertSemantics(this.prefix, name, semantics)

    const fullReference = `${this.prefix}:${name}`
    const mergedDefinitions = {
      ...this.definitions(),
      ...definitions,
    }
    delete mergedDefinitions[fullReference]
    const evaluated = evaluateExpression(expression, {
      ...evaluationOptions,
      lexicons: this.mergeLexicons(evaluationOptions.lexicons),
      definitions: mergedDefinitions,
    })
    const dependencies = collectDependencies(evaluated, this, options.definitions ?? {}, fullReference)
    const record: DerivedGlyphRecord = {
      reference: fullReference,
      expression: evaluated.source,
      body: evaluated.body,
      svg: evaluated.svg,
      width: evaluated.width,
      height: evaluated.height,
      references: evaluated.references.map(reference => ({ ...reference })),
      dependencies,
      ...(semantics === undefined
        ? {}
        : {
            semantics: cloneSemantics(semantics),
          }),
    }
    this.records.set(name, record)
    return cloneRecord(record)
  }

  remove(name: string): boolean {
    return this.records.delete(name)
  }

  version(): string {
    const payload = {
      prefix: this.prefix,
      glyphs: this.list().map(record => ({
        reference: record.reference,
        expression: record.expression,
        body: record.body,
        width: record.width,
        height: record.height,
        references: record.references,
        dependencies: record.dependencies,
      })),
    }
    return `0.1.0+${stableHash(JSON.stringify(payload))}`
  }

  toManifest(): DerivedManifest {
    const glyphs: Record<string, DerivedGlyphRecord> = {}
    for (const name of this.names()) {
      const record = this.records.get(name)!
      glyphs[name] = cloneRecord(record)
    }
    return {
      format: DERIVED_MANIFEST_FORMAT,
      formatVersion: DERIVED_MANIFEST_VERSION,
      prefix: this.prefix,
      version: this.version(),
      glyphs,
    }
  }

  toIconifyJSON(options: DerivedIconifyOptions = {}): IconifyJSON {
    const prefix = options.prefix ?? this.prefix
    const prefixErrors = validatePrefixName(prefix)
    if (prefixErrors.length > 0)
      throw new DerivedGlyphError('invalid-manifest', `导出 prefix "${prefix}" 不合法：${prefixErrors[0]}`)
    const records = this.list()
    const baseWidth = options.width ?? records[0]?.width ?? 24
    const baseHeight = options.height ?? records[0]?.height ?? 24
    const icons: IconifyJSON['icons'] = {}
    for (const record of records) {
      const icon: IconifyJSON['icons'][string] = {
        body: record.body,
      }
      if (record.width !== baseWidth)
        icon.width = record.width
      if (record.height !== baseHeight)
        icon.height = record.height
      icons[recordName(record.reference)] = icon
    }
    return {
      prefix,
      width: baseWidth,
      height: baseHeight,
      info: {
        name: options.name ?? 'Derived glyphs',
        total: records.length,
        version: options.version ?? this.version(),
        category: options.category ?? 'derived',
        tags: options.tags ?? ['derived'],
      },
      icons,
    }
  }

  toLexicon(prefix: string = this.prefix): NamespaceLexicon | null {
    const glyphs: NamespaceLexicon['glyphs'] = {}
    for (const record of this.list()) {
      if (!record.semantics)
        continue
      const name = recordName(record.reference)
      glyphs[name] = cloneSemantics(record.semantics)
    }
    if (Object.keys(glyphs).length === 0)
      return null
    return {
      prefix,
      version: this.version(),
      glyphs,
    }
  }

  drift(nameOrReference: string, options: DerivedDriftOptions = {}): DerivedDriftReport {
    const record = this.record(nameOrReference)
    if (!record)
      throw new DerivedGlyphError('not-found', `未找到派生字 ${nameOrReference}`)
    const baseRegistry = options.registry ?? new Registry(options.namespaces ?? [])
    const base: ReferenceDrift[] = []
    const derived: DerivedDerivedDrift[] = []
    const errors: string[] = []
    try {
      const current = evaluateExpression(record.expression, {
        registry: baseRegistry,
        lexicons: options.lexicons,
        definitions: this.definitions(),
      })
      base.push(...diffExpressionReferences(current.references, record.references))
    }
    catch (error) {
      if (error instanceof WeaveReferenceError) {
        errors.push(error.message)
      }
      else {
        errors.push(error instanceof Error
          ? error.message
          : String(error))
      }
    }
    const sourceRegistry = options.derived ?? this
    for (const dependency of record.dependencies) {
      if (dependency.kind !== 'derived')
        continue
      const current = sourceRegistry.record(dependency.reference)
      const actual = current
        ? stableHash(current.expression)
        : null
      if (actual !== dependency.version) {
        derived.push({
          reference: dependency.reference,
          expected: dependency.version,
          actual,
        })
      }
    }
    return {
      reference: record.reference,
      stale: base.length > 0 || derived.length > 0 || errors.length > 0,
      base,
      derived,
      errors,
    }
  }

  driftAll(options: DerivedDriftOptions = {}): DerivedDriftReport[] {
    return this.list().map(record => this.drift(record.reference, options))
  }
}

export function collectExpressionReferences(node: ExpressionNode): string[] {
  const references = new Set<string>()
  const visit = (current: ExpressionNode): void => {
    if (current.type === 'reference') {
      references.add(current.reference)
      return
    }
    for (const arg of current.args)
      visit(arg)
  }
  visit(node)
  return [
    ...references,
  ].sort((a, b) => a.localeCompare(b))
}

export function validateDerivedManifest(data: unknown): string[] {
  const errors: string[] = []
  if (!isRecord(data)) {
    errors.push('根必须是 JSON 对象')
    return errors
  }
  if (data.format !== DERIVED_MANIFEST_FORMAT)
    errors.push(`format 必须是 "${DERIVED_MANIFEST_FORMAT}"`)
  if (data.formatVersion !== DERIVED_MANIFEST_VERSION)
    errors.push(`formatVersion 必须是 ${DERIVED_MANIFEST_VERSION}`)
  const prefix = data.prefix
  if (typeof prefix !== 'string') {
    errors.push('prefix 必须是字符串')
    return errors
  }
  for (const issue of validatePrefixName(prefix))
    errors.push(`prefix 不合法：${issue}`)
  if (data.version !== undefined && (typeof data.version !== 'string' || data.version.trim() === ''))
    errors.push('version 必须是非空字符串')
  const glyphs = data.glyphs
  if (!isRecord(glyphs)) {
    errors.push('glyphs 必须是对象')
    return errors
  }
  const names = Object.keys(glyphs)
  if (names.length === 0)
    errors.push('glyphs 至少需要包含 1 个派生字')
  for (const name of names) {
    const location = `glyphs.${name}`
    for (const issue of validateIconName(name))
      errors.push(`${location} 名称不合法：${issue}`)
    const glyph = glyphs[name]
    if (!isRecord(glyph)) {
      errors.push(`${location} 必须是对象`)
      continue
    }
    for (const key of Object.keys(glyph)) {
      if (!RECORD_FIELDS.has(key))
        errors.push(`${location} 包含未知字段 "${key}"`)
    }
    if (glyph.reference !== undefined && glyph.reference !== `${prefix}:${name}`)
      errors.push(`${location}.reference 必须是 "${prefix}:${name}"`)
    if (typeof glyph.expression !== 'string' || glyph.expression.trim() === '') {
      errors.push(`${location}.expression 必须是非空字符串`)
    }
    else {
      try {
        parseExpression(glyph.expression)
      }
      catch (error) {
        errors.push(`${location}.expression 无法解析：${error instanceof Error
          ? error.message
          : String(error)}`)
      }
    }
    if (typeof glyph.body !== 'string' || glyph.body.trim() === '') {
      errors.push(`${location}.body 必须是非空字符串`)
    }
    else {
      const bodyError = validateBody(glyph.body)
      if (bodyError)
        errors.push(`${location}.body 不合法：${bodyError}`)
    }
    if (typeof glyph.svg !== 'string' || !glyph.svg.trim().startsWith('<svg')) {
      errors.push(`${location}.svg 必须是 SVG 文档字符串`)
    }
    validateDimension(glyph.width, `${location}.width`, errors)
    validateDimension(glyph.height, `${location}.height`, errors)
    if (!Array.isArray(glyph.references)) {
      errors.push(`${location}.references 必须是数组`)
    }
    else {
      glyph.references.forEach((reference, index) => {
        validateReferenceSnapshot(reference, `${location}.references[${index}]`, errors)
      })
    }
    if (!Array.isArray(glyph.dependencies)) {
      errors.push(`${location}.dependencies 必须是数组`)
    }
    else {
      glyph.dependencies.forEach((dependency, index) => {
        validateDependency(dependency, `${location}.dependencies[${index}]`, errors)
      })
    }
    if (glyph.semantics !== undefined) {
      for (const issue of semanticsIssues(prefix, name, glyph.semantics))
        errors.push(`${location}.semantics ${issue}`)
    }
  }
  return errors
}

function validateBody(body: string): string | null {
  try {
    const root = getRootElement(parseSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${body}</svg>`))
    if (root.children.length === 0)
      return 'body 不能为空'
    for (const node of root.children) {
      if (node.type !== 'element' || node.name.toLowerCase() !== 'path')
        return 'body 只允许 <path> 元素'
      let d: string | null = null
      for (const attribute of node.attributes) {
        if (!CANONICAL_PATH_ATTRIBUTE_SET.has(attribute.name))
          return `不支持的 path 属性 "${attribute.name}"`
        if (attribute.name === 'd')
          d = attribute.value
      }
      if (!d)
        return 'path 缺少 d 属性'
      parsePathData(d)
    }
    return null
  }
  catch (error) {
    return error instanceof Error
      ? error.message
      : String(error)
  }
}

function validateDimension(value: unknown, location: string, errors: string[]): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1024)
    errors.push(`${location} 必须是 0 到 1024 之间的数字`)
}

function validateReferenceSnapshot(value: unknown, location: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${location} 必须是对象`)
    return
  }
  if (typeof value.reference !== 'string' || value.reference === '')
    errors.push(`${location}.reference 必须是非空字符串`)
  if (typeof value.canonicalName !== 'string' || value.canonicalName === '')
    errors.push(`${location}.canonicalName 必须是非空字符串`)
  if (value.namespaceVersion !== null && typeof value.namespaceVersion !== 'string')
    errors.push(`${location}.namespaceVersion 必须是字符串或 null`)
  if (typeof value.width !== 'number' || !Number.isFinite(value.width) || value.width <= 0)
    errors.push(`${location}.width 必须是正数`)
  if (typeof value.height !== 'number' || !Number.isFinite(value.height) || value.height <= 0)
    errors.push(`${location}.height 必须是正数`)
}

function validateDependency(value: unknown, location: string, errors: string[]): void {
  if (!isRecord(value)) {
    errors.push(`${location} 必须是对象`)
    return
  }
  if (typeof value.reference !== 'string' || value.reference === '')
    errors.push(`${location}.reference 必须是非空字符串`)
  if (value.kind !== 'base' && value.kind !== 'derived')
    errors.push(`${location}.kind 必须是 base 或 derived`)
  if (value.version !== null && typeof value.version !== 'string')
    errors.push(`${location}.version 必须是字符串或 null`)
}

function assertSemantics(prefix: string, name: string, semantics: LexiconGlyph): void {
  const issues = semanticsIssues(prefix, name, semantics)
  if (issues.length > 0)
    throw new DerivedGlyphError('invalid-semantics', `派生字 ${prefix}:${name} 的语义记录不合法：${issues.join('; ')}`)
}

function semanticsIssues(prefix: string, name: string, semantics: unknown): string[] {
  const issues = validateNamespaceLexicon({
    prefix,
    glyphs: {
      [name]: semantics,
    },
  }, {
    expectedPrefix: prefix,
    validGlyphs: new Set([name]),
  })
  return issues.map(issue => `${issue.path}: ${issue.message}`)
}

function collectDependencies(
  evaluated: EvaluatedExpression,
  registry: DerivedRegistry,
  externalDefinitions: Readonly<Record<string, string | ExpressionNode>>,
  currentReference: string,
): DerivedDependency[] {
  const dependencies = new Map<string, DerivedDependency>()
  for (const snapshot of evaluated.references) {
    dependencies.set(snapshot.reference, {
      reference: snapshot.reference,
      kind: 'base',
      version: snapshot.namespaceVersion,
    })
  }
  for (const reference of collectExpressionReferences(evaluated.ast)) {
    if (reference === currentReference)
      continue
    const derivedRecord = registry.record(reference)
    if (derivedRecord) {
      dependencies.set(reference, {
        reference,
        kind: 'derived',
        version: stableHash(derivedRecord.expression),
      })
      continue
    }
    if (dependencies.has(reference))
      continue
    const external = externalDefinitions[reference]
    if (external !== undefined) {
      dependencies.set(reference, {
        reference,
        kind: 'derived',
        version: stableHash(typeof external === 'string'
          ? external
          : JSON.stringify(external)),
      })
      continue
    }
    dependencies.set(reference, {
      reference,
      kind: 'base',
      version: null,
    })
  }
  return [
    ...dependencies.values(),
  ].sort((a, b) => a.reference.localeCompare(b.reference))
}

function cloneRecord(record: DerivedGlyphRecord): DerivedGlyphRecord {
  return {
    ...record,
    references: record.references.map(reference => ({ ...reference })),
    dependencies: record.dependencies.map(dependency => ({ ...dependency })),
    ...(record.semantics === undefined
      ? {}
      : {
          semantics: cloneSemantics(record.semantics),
        }),
  }
}

function cloneSemantics(semantics: LexiconGlyph): LexiconGlyph {
  return JSON.parse(JSON.stringify(semantics)) as LexiconGlyph
}

function recordName(reference: string): string {
  const index = reference.indexOf(':')
  return index === -1
    ? reference
    : reference.slice(index + 1)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
