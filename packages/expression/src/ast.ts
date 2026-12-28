export type ExpressionValue = string | number | boolean

export interface ExpressionReferenceNode {
  type: 'reference'
  reference: string
}

export interface ExpressionCallNode {
  type: 'call'
  name: string
  args: ExpressionNode[]
  options: Record<string, ExpressionValue>
}

export type ExpressionNode = ExpressionReferenceNode | ExpressionCallNode

export const EXPRESSION_ERROR_CODES = [
  'syntax-error',
  'length-limit',
  'unknown-operation',
  'invalid-arguments',
  'invalid-option',
  'invalid-reference',
  'resolution-error',
  'cycle-detected',
  'depth-limit',
  'node-limit',
  'arg-limit',
  'size-limit',
  'path-limit',
  'empty-result',
  'stroke-only-boolean',
  'stroke-outline-failed',
  'anchor-not-allowed',
] as const

export type ExpressionErrorCode = typeof EXPRESSION_ERROR_CODES[number]

export class ExpressionError extends Error {
  readonly code: ExpressionErrorCode
  readonly offset: number | null

  constructor(code: ExpressionErrorCode, message: string, options: { offset?: number, cause?: unknown } = {}) {
    super(message, options.cause === undefined
      ? undefined
      : { cause: options.cause })
    this.name = 'ExpressionError'
    this.code = code
    this.offset = options.offset ?? null
  }
}

const BARE_VALUE_PATTERN = /^[A-Z_][\w-]*$/i
const NUMBER_LIKE_PATTERN = /^[+-]?(?:\d|\.)/

function formatValue(value: ExpressionValue): string {
  if (typeof value === 'boolean')
    return value ? 'true' : 'false'
  if (typeof value === 'number') {
    if (!Number.isFinite(value))
      throw new ExpressionError('invalid-option', `表达式数值必须有限，收到 ${String(value)}`)
    return String(Object.is(value, -0)
      ? 0
      : value)
  }
  if (value === '' || value === 'true' || value === 'false' || NUMBER_LIKE_PATTERN.test(value) || !BARE_VALUE_PATTERN.test(value))
    return JSON.stringify(value)
  return value
}

export function serializeExpression(node: ExpressionNode): string {
  if (node.type === 'reference')
    return node.reference
  const parts = node.args.map(serializeExpression)
  for (const key of Object.keys(node.options).sort(compareStrings))
    parts.push(`${key}=${formatValue(node.options[key]!)}`)
  return `${node.name}(${parts.join(', ')})`
}

function compareStrings(a: string, b: string): number {
  return a === b
    ? 0
    : a < b
      ? -1
      : 1
}
