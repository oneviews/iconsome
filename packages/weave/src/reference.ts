import type { IconifyAlias, IconifyIcon, IconifyJSON } from '@iconsome/iconify/schema'
import { normalizedIconToSvg } from '@iconsome/iconify/normalize'
import { validateIconName, validatePrefixName } from '@iconsome/iconify/schema'

export const DEFAULT_ICON_WIDTH = 16
export const DEFAULT_ICON_HEIGHT = 16

export interface IconReference {
  /** Normalized `prefix:name` string. */
  reference: string
  prefix: string
  name: string
}

export interface ResolvedIcon {
  reference: string
  prefix: string
  /** Requested icon or alias name. */
  name: string
  /** Underlying icon name in the namespace (differs from `name` for aliases). */
  canonicalName: string
  isAlias: boolean
  body: string
  width: number
  height: number
  left: number
  top: number
  /** Effective rotation as quarter turns (0-3). */
  rotate: number
  hFlip: boolean
  vFlip: boolean
  hidden: boolean
  /** SVG transform for flips/rotation within the icon box, `null` when not needed. */
  transform: string | null
  /** Standalone normalized SVG markup (with flips/rotation applied). */
  svg: string
}

export type WeaveReferenceErrorCode
  = | 'invalid-reference'
    | 'invalid-namespace'
    | 'namespace-conflict'
    | 'namespace-not-found'
    | 'icon-not-found'

export class WeaveReferenceError extends Error {
  readonly code: WeaveReferenceErrorCode
  readonly reference: string

  constructor(code: WeaveReferenceErrorCode, message: string, reference: string) {
    super(message)
    this.name = 'WeaveReferenceError'
    this.code = code
    this.reference = reference
  }
}

export class InvalidIconReferenceError extends WeaveReferenceError {
  constructor(message: string, reference: string) {
    super('invalid-reference', message, reference)
    this.name = 'InvalidIconReferenceError'
  }
}

export class InvalidNamespaceError extends WeaveReferenceError {
  constructor(message: string, prefix: string) {
    super('invalid-namespace', message, prefix)
    this.name = 'InvalidNamespaceError'
  }
}

export class NamespaceConflictError extends WeaveReferenceError {
  constructor(prefix: string) {
    super('namespace-conflict', `命名空间 "${prefix}" 已注册，不能重复注册相同 prefix`, prefix)
    this.name = 'NamespaceConflictError'
  }
}

export class NamespaceNotFoundError extends WeaveReferenceError {
  readonly prefix: string

  constructor(prefix: string, reference: string) {
    super('namespace-not-found', `未找到命名空间 "${prefix}"（引用 ${reference}）`, reference)
    this.name = 'NamespaceNotFoundError'
    this.prefix = prefix
  }
}

export class IconNotFoundError extends WeaveReferenceError {
  readonly prefix: string
  readonly iconName: string

  constructor(prefix: string, iconName: string, reference: string, detail?: string) {
    super(
      'icon-not-found',
      detail ?? `命名空间 "${prefix}" 中不存在图标 "${iconName}"（引用 ${reference}）`,
      reference,
    )
    this.name = 'IconNotFoundError'
    this.prefix = prefix
    this.iconName = iconName
  }
}

export function parseIconReference(reference: string): IconReference {
  const normalized = reference.trim()
  if (normalized === '')
    throw new InvalidIconReferenceError('图标引用不能为空，应为 "prefix:name"', reference)

  const parts = normalized.split(':')
  if (parts.length !== 2)
    throw new InvalidIconReferenceError(`无效的图标引用 "${reference}"，应为 "prefix:name"`, reference)
  const prefix = parts[0]!
  const name = parts[1]!
  if (prefix === '' || name === '')
    throw new InvalidIconReferenceError(`无效的图标引用 "${reference}"，prefix 与 name 均不能为空`, reference)

  const prefixErrors = validatePrefixName(prefix)
  if (prefixErrors.length > 0)
    throw new InvalidIconReferenceError(`无效的图标引用 "${reference}"：prefix "${prefix}" 不合法（${prefixErrors[0]}）`, reference)
  const nameErrors = validateIconName(name)
  if (nameErrors.length > 0)
    throw new InvalidIconReferenceError(`无效的图标引用 "${reference}"：图标名 "${name}" 不合法（${nameErrors[0]}）`, reference)

  return { reference: normalized, prefix, name }
}

export class NamespaceRegistry {
  private readonly namespaces = new Map<string, IconifyJSON>()

  constructor(namespaces: Iterable<IconifyJSON> = []) {
    for (const namespace of namespaces)
      this.register(namespace)
  }

  register(namespace: IconifyJSON): this {
    const prefix = namespace.prefix
    if (typeof prefix !== 'string' || prefix === '')
      throw new InvalidNamespaceError('命名空间缺少有效的 prefix', String(prefix))
    const prefixErrors = validatePrefixName(prefix)
    if (prefixErrors.length > 0)
      throw new InvalidNamespaceError(`命名空间 prefix "${prefix}" 不合法：${prefixErrors[0]}`, prefix)
    if (this.namespaces.has(prefix))
      throw new NamespaceConflictError(prefix)
    this.namespaces.set(prefix, namespace)
    return this
  }

  get(prefix: string): IconifyJSON | undefined {
    return this.namespaces.get(prefix)
  }

  has(prefix: string): boolean {
    return this.namespaces.has(prefix)
  }

  prefixes(): string[] {
    return [
      ...this.namespaces.keys(),
    ].sort(compareStrings)
  }

  list(): IconifyJSON[] {
    return this.prefixes().map(prefix => this.namespaces.get(prefix)!)
  }

  resolve(reference: string): ResolvedIcon {
    const parsed = parseIconReference(reference)
    const namespace = this.namespaces.get(parsed.prefix)
    if (!namespace)
      throw new NamespaceNotFoundError(parsed.prefix, parsed.reference)

    const icons = namespace.icons ?? {}
    const aliases = namespace.aliases ?? {}
    const directIcon = Object.hasOwn(icons, parsed.name)
      ? icons[parsed.name]
      : undefined
    if (directIcon)
      return resolveIconData(namespace, parsed, parsed.name, directIcon, null)

    const alias = Object.hasOwn(aliases, parsed.name)
      ? aliases[parsed.name]
      : undefined
    if (alias) {
      const parentIcon = Object.hasOwn(icons, alias.parent)
        ? icons[alias.parent]
        : undefined
      if (!parentIcon) {
        throw new IconNotFoundError(
          parsed.prefix,
          parsed.name,
          parsed.reference,
          `别名 "${parsed.name}" 引用的 parent "${alias.parent}" 不存在（引用 ${parsed.reference}）`,
        )
      }
      return resolveIconData(namespace, parsed, alias.parent, parentIcon, alias)
    }

    throw new IconNotFoundError(parsed.prefix, parsed.name, parsed.reference)
  }
}

export function resolveIconReference(reference: string, registry: NamespaceRegistry): ResolvedIcon {
  return registry.resolve(reference)
}

function resolveIconData(
  namespace: IconifyJSON,
  parsed: IconReference,
  canonicalName: string,
  icon: IconifyIcon,
  alias: IconifyAlias | null,
): ResolvedIcon {
  const width = positiveNumber(alias?.width) ?? positiveNumber(icon.width) ?? positiveNumber(namespace.width) ?? DEFAULT_ICON_WIDTH
  const height = positiveNumber(alias?.height) ?? positiveNumber(icon.height) ?? positiveNumber(namespace.height) ?? DEFAULT_ICON_HEIGHT
  const left = finiteNumber(alias?.left) ?? finiteNumber(icon.left) ?? finiteNumber(namespace.left) ?? 0
  const top = finiteNumber(alias?.top) ?? finiteNumber(icon.top) ?? finiteNumber(namespace.top) ?? 0
  const rotate = normalizeQuarterTurns((icon.rotate ?? 0) + (alias?.rotate ?? 0))
  const hFlip = Boolean(icon.hFlip) !== Boolean(alias?.hFlip)
  const vFlip = Boolean(icon.vFlip) !== Boolean(alias?.vFlip)
  const hidden = Boolean(icon.hidden) || Boolean(alias?.hidden)
  const transform = buildTransform(width, height, rotate, hFlip, vFlip)
  const body = icon.body
  const renderBody = transform
    ? `<g transform="${transform}">${body}</g>`
    : body

  return {
    reference: parsed.reference,
    prefix: parsed.prefix,
    name: parsed.name,
    canonicalName,
    isAlias: alias !== null,
    body,
    width,
    height,
    left,
    top,
    rotate,
    hFlip,
    vFlip,
    hidden,
    transform,
    svg: normalizedIconToSvg({ body: renderBody, width, height }),
  }
}

function buildTransform(width: number, height: number, rotate: number, hFlip: boolean, vFlip: boolean): string | null {
  if (rotate === 0 && !hFlip && !vFlip)
    return null
  const cx = formatNumber(width / 2)
  const cy = formatNumber(height / 2)
  const scaleX = hFlip
    ? -1
    : 1
  const scaleY = vFlip
    ? -1
    : 1
  return `translate(${cx} ${cy}) scale(${scaleX} ${scaleY}) rotate(${rotate * 90}) translate(${-Number(cx)} ${-Number(cy)})`
}

function normalizeQuarterTurns(value: number): number {
  if (!Number.isFinite(value))
    return 0
  const turns = Math.trunc(value) % 4
  return turns < 0
    ? turns + 4
    : turns
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(4)))
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
