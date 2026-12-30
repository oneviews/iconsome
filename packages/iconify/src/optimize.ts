import type { SvgElement } from '@iconsome/svg'
import type { IconifyJSON } from './schema.ts'
import { Buffer } from 'node:buffer'
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib'
import {
  getAttribute,
  getRootElement,
  optimizePathDataWithMetrics,
  parsePathData,
  parseSvg,
  serializeSvg,
} from '@iconsome/svg'

export interface OptimizeIconOptions {
  /** Max decimals kept in optimized coordinates. Defaults to 2. */
  precision?: number
  /** Polyline simplification tolerance. Defaults to 0.1. */
  tolerance?: number
  /** Prefer relative command encoding. */
  preferRelative?: boolean
  /** Merge adjacent `<path>` elements with identical presentation attributes. Defaults to `true`. */
  mergeSameStyle?: boolean
}

export interface CompressionMetrics {
  rawBytes: number
  gzipBytes: number
  brotliBytes: number
}

export interface IconOptimizationMetrics {
  pathsBefore: number
  pathsAfter: number
  commandsBefore: number
  commandsAfter: number
  maxDecimalsBefore: number
  maxDecimalsAfter: number
  bodyRawBefore: number
  bodyRawAfter: number
  bodyGzipBefore: number
  bodyGzipAfter: number
  bodyBrotliBefore: number
  bodyBrotliAfter: number
}

export interface OptimizeIconBodyResult {
  body: string
  metrics: IconOptimizationMetrics
}

export interface NamespaceOptimizationMetrics {
  prefix: string
  iconCount: number
  bodyRawBefore: number
  bodyRawAfter: number
  bodyGzipBefore: number
  bodyGzipAfter: number
  bodyBrotliBefore: number
  bodyBrotliAfter: number
  jsonRawBefore: number
  jsonRawAfter: number
  jsonGzipBefore: number
  jsonGzipAfter: number
  jsonBrotliBefore: number
  jsonBrotliAfter: number
  maxPathsAfter: number
  maxCommandsAfter: number
  maxDecimalsAfter: number
  icons: Record<string, IconOptimizationMetrics>
}

export interface IconBudget {
  maxBodyRawBytes: number
  maxBodyBrotliBytes: number
  maxBodyGzipBytes: number
  maxPaths: number
  maxCommands: number
  maxDecimals: number
}

export const DEFAULT_ICON_BUDGET: Readonly<IconBudget> = Object.freeze({
  maxBodyRawBytes: 4096,
  maxBodyBrotliBytes: 2048,
  maxBodyGzipBytes: 2048,
  maxPaths: 16,
  maxCommands: 256,
  maxDecimals: 2,
})

export interface NamespaceBudget extends IconBudget {
  maxNamespaceBrotliBytes: number
  maxNamespaceGzipBytes: number
  maxNamespaceRawBytes: number
}

export const DEFAULT_NAMESPACE_BUDGET: Readonly<NamespaceBudget> = Object.freeze({
  ...DEFAULT_ICON_BUDGET,
  maxNamespaceBrotliBytes: 65_536,
  maxNamespaceGzipBytes: 65_536,
  maxNamespaceRawBytes: 131_072,
})

/** Scales namespace JSON budgets with entry count (icons + aliases) while keeping a floor for small sets. */
export function resolveNamespaceBudget(entryCount: number): NamespaceBudget {
  const count = Number.isFinite(entryCount)
    ? Math.max(0, Math.floor(entryCount))
    : 0
  return {
    ...DEFAULT_NAMESPACE_BUDGET,
    maxNamespaceRawBytes: Math.max(DEFAULT_NAMESPACE_BUDGET.maxNamespaceRawBytes, count * 512),
    maxNamespaceGzipBytes: Math.max(DEFAULT_NAMESPACE_BUDGET.maxNamespaceGzipBytes, count * 128),
    maxNamespaceBrotliBytes: Math.max(DEFAULT_NAMESPACE_BUDGET.maxNamespaceBrotliBytes, count * 128),
  }
}

export interface OptimizationBudgetViolation {
  namespace: string
  icon: string | null
  metric: string
  actual: number
  limit: number
  message: string
}

export interface OptimizeIconArtifactResult {
  artifact: IconifyJSON
  metrics: NamespaceOptimizationMetrics
}

export function measureCompression(text: string): CompressionMetrics {
  const buffer = Buffer.from(text, 'utf8')
  return {
    rawBytes: buffer.length,
    gzipBytes: gzipSync(buffer, { level: 9 }).length,
    brotliBytes: brotliCompressSync(buffer, {
      params: {
        [zlibConstants.BROTLI_PARAM_QUALITY]: 9,
      },
    }).length,
  }
}

export function optimizeIconBody(body: string, options: OptimizeIconOptions = {}): OptimizeIconBodyResult {
  const precision = options.precision ?? 2
  const mergeSameStyle = options.mergeSameStyle ?? true
  const document = parseSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`)
  const root = getRootElement(document)
  const pathElements = root.children.filter((node): node is SvgElement => node.type === 'element' && node.name.toLowerCase() === 'path')
  const pathsBefore = pathElements.length
  let commandsBefore = 0
  let maxDecimalsBefore = 0
  const optimizedPaths: Array<{ attributes: Record<string, string>, d: string }> = []
  let commandsAfter = 0
  let maxDecimalsAfter = 0
  for (const path of pathElements) {
    const d = getAttribute(path, 'd')
    if (!d)
      continue
    commandsBefore += parsePathData(d).length
    maxDecimalsBefore = Math.max(maxDecimalsBefore, countDecimals(d))
    const optimized = optimizePathDataWithMetrics(d, {
      precision,
      tolerance: options.tolerance ?? 0.1,
      preferRelative: options.preferRelative,
    })
    commandsAfter += optimized.commandsAfter
    maxDecimalsAfter = Math.max(maxDecimalsAfter, countDecimals(optimized.text))
    const attributes: Record<string, string> = {}
    for (const attr of path.attributes) {
      if (attr.name !== 'd')
        attributes[attr.name] = attr.value
    }
    optimizedPaths.push({ attributes, d: optimized.text })
  }

  const merged: Array<{ attributes: Record<string, string>, dParts: string[] }> = []
  for (const path of optimizedPaths) {
    if (mergeSameStyle) {
      const key = styleKey(path.attributes)
      const existing = merged.find(item => styleKey(item.attributes) === key)
      if (existing) {
        existing.dParts.push(path.d)
        continue
      }
    }
    merged.push({
      attributes: path.attributes,
      dParts: [path.d],
    })
  }
  const bodyAfter = merged.map((item) => {
    const attributes = [
      {
        name: 'd',
        value: item.dParts.join(' '),
        quote: '"' as const,
      },
      ...Object.keys(item.attributes)
        .sort()
        .map(name => ({ name, value: item.attributes[name]!, quote: '"' as const })),
    ]
    const element: SvgElement = {
      type: 'element',
      name: 'path',
      attributes,
      children: [],
      selfClosing: true,
    }
    return serializeSvg({
      type: 'document',
      children: [element],
    })
  }).join('')

  const before = measureCompression(body)
  const after = measureCompression(bodyAfter)
  return {
    body: bodyAfter,
    metrics: {
      pathsBefore,
      pathsAfter: merged.length,
      commandsBefore,
      commandsAfter,
      maxDecimalsBefore,
      maxDecimalsAfter,
      bodyRawBefore: before.rawBytes,
      bodyRawAfter: after.rawBytes,
      bodyGzipBefore: before.gzipBytes,
      bodyGzipAfter: after.gzipBytes,
      bodyBrotliBefore: before.brotliBytes,
      bodyBrotliAfter: after.brotliBytes,
    },
  }
}

export function optimizeIconArtifact(
  artifact: IconifyJSON,
  options: OptimizeIconOptions & { budget?: Partial<NamespaceBudget>, checkBudget?: boolean } = {},
): OptimizeIconArtifactResult {
  const jsonBefore = `${JSON.stringify(artifact, null, 2)}\n`
  const next: IconifyJSON = {
    ...artifact,
    icons: {},
  }
  const icons: Record<string, IconOptimizationMetrics> = {}
  let bodyRawBefore = 0
  let bodyRawAfter = 0
  let bodyGzipBefore = 0
  let bodyGzipAfter = 0
  let bodyBrotliBefore = 0
  let bodyBrotliAfter = 0
  let maxPathsAfter = 0
  let maxCommandsAfter = 0
  let maxDecimalsAfter = 0

  for (const [name, icon] of Object.entries(artifact.icons)) {
    const optimized = optimizeIconBody(icon.body, options)
    next.icons[name] = {
      ...icon,
      body: optimized.body,
    }
    icons[name] = optimized.metrics
    bodyRawBefore += optimized.metrics.bodyRawBefore
    bodyRawAfter += optimized.metrics.bodyRawAfter
    bodyGzipBefore += optimized.metrics.bodyGzipBefore
    bodyGzipAfter += optimized.metrics.bodyGzipAfter
    bodyBrotliBefore += optimized.metrics.bodyBrotliBefore
    bodyBrotliAfter += optimized.metrics.bodyBrotliAfter
    maxPathsAfter = Math.max(maxPathsAfter, optimized.metrics.pathsAfter)
    maxCommandsAfter = Math.max(maxCommandsAfter, optimized.metrics.commandsAfter)
    maxDecimalsAfter = Math.max(maxDecimalsAfter, optimized.metrics.maxDecimalsAfter)
  }

  const jsonBeforeMetrics = measureCompression(jsonBefore)
  const jsonAfter = `${JSON.stringify(next, null, 2)}\n`
  const jsonAfterMetrics = measureCompression(jsonAfter)
  const metrics: NamespaceOptimizationMetrics = {
    prefix: artifact.prefix,
    iconCount: Object.keys(artifact.icons).length,
    bodyRawBefore,
    bodyRawAfter,
    bodyGzipBefore,
    bodyGzipAfter,
    bodyBrotliBefore,
    bodyBrotliAfter,
    jsonRawBefore: jsonBeforeMetrics.rawBytes,
    jsonRawAfter: jsonAfterMetrics.rawBytes,
    jsonGzipBefore: jsonBeforeMetrics.gzipBytes,
    jsonGzipAfter: jsonAfterMetrics.gzipBytes,
    jsonBrotliBefore: jsonBeforeMetrics.brotliBytes,
    jsonBrotliAfter: jsonAfterMetrics.brotliBytes,
    maxPathsAfter,
    maxCommandsAfter,
    maxDecimalsAfter,
    icons,
  }
  if (options.checkBudget !== false) {
    const violations = checkNamespaceBudget(metrics, {
      ...DEFAULT_NAMESPACE_BUDGET,
      ...options.budget,
    })
    if (violations.length > 0) {
      throw new Error(`图标优化预算超限：\n${violations.map(v => `- ${v.message}`).join('\n')}`)
    }
  }
  return { artifact: next, metrics }
}

export function checkIconBudget(
  namespace: string,
  icon: string,
  metrics: IconOptimizationMetrics,
  budget: IconBudget = DEFAULT_ICON_BUDGET,
): OptimizationBudgetViolation[] {
  const violations: OptimizationBudgetViolation[] = []
  const add = (metric: string, actual: number, limit: number): void => {
    if (actual > limit) {
      violations.push({
        namespace,
        icon,
        metric,
        actual,
        limit,
        message: `${namespace}:${icon} 的 ${metric} 为 ${actual}，超过预算 ${limit}`,
      })
    }
  }
  add('bodyRawBytes', metrics.bodyRawAfter, budget.maxBodyRawBytes)
  add('bodyGzipBytes', metrics.bodyGzipAfter, budget.maxBodyGzipBytes)
  add('bodyBrotliBytes', metrics.bodyBrotliAfter, budget.maxBodyBrotliBytes)
  add('paths', metrics.pathsAfter, budget.maxPaths)
  add('commands', metrics.commandsAfter, budget.maxCommands)
  add('maxDecimals', metrics.maxDecimalsAfter, budget.maxDecimals)
  return violations
}

export function checkNamespaceBudget(
  metrics: NamespaceOptimizationMetrics,
  budget: NamespaceBudget = DEFAULT_NAMESPACE_BUDGET,
): OptimizationBudgetViolation[] {
  const violations: OptimizationBudgetViolation[] = []
  const add = (metric: string, actual: number, limit: number): void => {
    if (actual > limit) {
      violations.push({
        namespace: metrics.prefix,
        icon: null,
        metric,
        actual,
        limit,
        message: `${metrics.prefix} 的 ${metric} 为 ${actual}，超过预算 ${limit}`,
      })
    }
  }
  add('jsonRawBytes', metrics.jsonRawAfter, budget.maxNamespaceRawBytes)
  add('jsonGzipBytes', metrics.jsonGzipAfter, budget.maxNamespaceGzipBytes)
  add('jsonBrotliBytes', metrics.jsonBrotliAfter, budget.maxNamespaceBrotliBytes)
  for (const [icon, iconMetrics] of Object.entries(metrics.icons))
    violations.push(...checkIconBudget(metrics.prefix, icon, iconMetrics, budget))
  return violations
}

function styleKey(attributes: Record<string, string>): string {
  return Object.keys(attributes)
    .sort()
    .map(key => `${key}=${attributes[key]}`)
    .join('\u0000')
}

function countDecimals(d: string): number {
  let max = 0
  for (const match of d.matchAll(/\.(\d+)/g))
    max = Math.max(max, match[1]!.length)
  return max
}
