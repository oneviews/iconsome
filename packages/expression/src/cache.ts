import type { NamespaceRegistry } from '@iconsome/weave'
import type { EvaluatedExpression, EvaluateExpressionOptions } from './evaluator.ts'
import { evaluateExpression } from './evaluator.ts'
import { canonicalizeExpression } from './parser.ts'

export interface ExpressionCacheStats {
  hits: number
  misses: number
  size: number
  maxEntries: number
}

/** Deterministic 64-bit FNV-1a hash as 16 hex chars (browser and Node compatible). */
export function stableHash(input: string): string {
  let hash = 0xCBF29CE484222325n
  const prime = 0x100000001B3n
  for (let index = 0; index < input.length; index++) {
    hash ^= BigInt(input.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * prime)
  }
  return hash.toString(16).padStart(16, '0')
}

/** Stable cache key for an expression + namespace/library version signature. */
export function expressionCacheKey(
  source: string,
  namespaceVersions: readonly string[] | Readonly<Record<string, string | null | undefined>> = [],
): string {
  const canonical = canonicalizeExpression(source)
  const versions = Array.isArray(namespaceVersions)
    ? [...namespaceVersions].sort()
    : (() => {
        const record = namespaceVersions as Readonly<Record<string, string | null | undefined>>
        return Object.keys(record)
          .sort()
          .map(prefix => `${prefix}@${record[prefix] ?? ''}`)
      })()
  return stableHash(`${canonical}\n${versions.join('\n')}`)
}

/** Namespace version signature used for cache keys (prefix@info.version). */
export function namespaceVersionSignature(registry: NamespaceRegistry): string[] {
  return registry.prefixes().map((prefix) => {
    const version = registry.get(prefix)?.info?.version
    return `${prefix}@${typeof version === 'string'
      ? version
      : ''}`
  })
}

/** Bounded LRU cache for deterministic expression evaluation results. */
export class ExpressionCache<T = EvaluatedExpression> {
  readonly maxEntries: number
  private readonly entries = new Map<string, T>()
  private hitCount = 0
  private missCount = 0

  constructor(maxEntries = 128) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1)
      throw new Error('maxEntries 必须是正整数')
    this.maxEntries = maxEntries
  }

  get(key: string): T | undefined {
    const value = this.entries.get(key)
    if (value === undefined) {
      this.missCount++
      return undefined
    }
    this.hitCount++
    this.entries.delete(key)
    this.entries.set(key, value)
    return value
  }

  set(key: string, value: T): void {
    if (this.entries.has(key))
      this.entries.delete(key)
    this.entries.set(key, value)
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined)
        break
      this.entries.delete(oldest)
    }
  }

  clear(): void {
    this.entries.clear()
    this.hitCount = 0
    this.missCount = 0
  }

  stats(): ExpressionCacheStats {
    return {
      hits: this.hitCount,
      misses: this.missCount,
      size: this.entries.size,
      maxEntries: this.maxEntries,
    }
  }
}

/** Evaluates an expression using a version-keyed cache (dictionary/derived-result compression). */
export function evaluateExpressionCached(
  source: string,
  options: EvaluateExpressionOptions,
  cache: ExpressionCache<EvaluatedExpression>,
): EvaluatedExpression {
  const registry = options.registry
  const versions = registry
    ? namespaceVersionSignature(registry)
    : (options.namespaces ?? []).map(namespace => `${namespace.prefix}@${namespace.info?.version ?? ''}`).sort()
  const key = expressionCacheKey(source, versions)
  const cached = cache.get(key)
  if (cached)
    return cached
  const result = evaluateExpression(source, options)
  cache.set(key, result)
  return result
}
