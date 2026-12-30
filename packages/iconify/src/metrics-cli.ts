import type { NamespaceOptimizationMetrics, OptimizationBudgetViolation } from './optimize.ts'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { buildSetsRoot } from './build.ts'
import { buildDerivedNamespace, readDerivedManifestFile } from './derived.ts'
import {
  checkNamespaceBudget,
  DEFAULT_NAMESPACE_BUDGET,
  optimizeIconArtifact,
  resolveNamespaceBudget,
} from './optimize.ts'

const USAGE = `用法：metrics [选项]

对 sets/ 执行交付路径优化与压缩预算检查，输出 raw / gzip / Brotli 指标。

选项：
  --sets <dir>   sets 根目录（默认：sets）
  --derived <file> 派生字清单（默认：derived/registry.json；不存在则跳过）
  --out <file>   写入 JSON 报告（默认：dist/iconify/metrics.json）
  --json         以 JSON 输出到 stdout
  --no-check     不因预算超限失败（仍输出违规项）
  -h, --help     显示帮助
`

interface Options {
  sets: string
  derived: string
  out: string
  json: boolean
  check: boolean
}

function parseArgs(argv: string[]): Options | { error: string } | { help: true } {
  const options: Options = {
    sets: 'sets',
    derived: 'derived/registry.json',
    out: 'dist/iconify/metrics.json',
    json: false,
    check: true,
  }
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]!
    if (arg === '-h' || arg === '--help')
      return { help: true }
    if (arg === '--json') {
      options.json = true
      continue
    }
    if (arg === '--no-check') {
      options.check = false
      continue
    }
    if (arg === '--sets' || arg === '--derived' || arg === '--out') {
      const value = argv[++index]
      if (!value)
        return { error: `${arg} 缺少参数` }
      if (arg === '--sets')
        options.sets = value
      else if (arg === '--derived')
        options.derived = value
      else
        options.out = value
      continue
    }
    return { error: `未知参数 "${arg}"` }
  }
  return options
}

interface Totals {
  icons: number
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
}

function sumMetrics(list: readonly NamespaceOptimizationMetrics[]): Totals {
  const totals: Totals = {
    icons: 0,
    bodyRawBefore: 0,
    bodyRawAfter: 0,
    bodyGzipBefore: 0,
    bodyGzipAfter: 0,
    bodyBrotliBefore: 0,
    bodyBrotliAfter: 0,
    jsonRawBefore: 0,
    jsonRawAfter: 0,
    jsonGzipBefore: 0,
    jsonGzipAfter: 0,
    jsonBrotliBefore: 0,
    jsonBrotliAfter: 0,
  }
  for (const item of list) {
    totals.icons += item.iconCount
    totals.bodyRawBefore += item.bodyRawBefore
    totals.bodyRawAfter += item.bodyRawAfter
    totals.bodyGzipBefore += item.bodyGzipBefore
    totals.bodyGzipAfter += item.bodyGzipAfter
    totals.bodyBrotliBefore += item.bodyBrotliBefore
    totals.bodyBrotliAfter += item.bodyBrotliAfter
    totals.jsonRawBefore += item.jsonRawBefore
    totals.jsonRawAfter += item.jsonRawAfter
    totals.jsonGzipBefore += item.jsonGzipBefore
    totals.jsonGzipAfter += item.jsonGzipAfter
    totals.jsonBrotliBefore += item.jsonBrotliBefore
    totals.jsonBrotliAfter += item.jsonBrotliAfter
  }
  return totals
}

function ratio(before: number, after: number): string {
  if (before === 0)
    return 'n/a'
  return `${Math.round((after / before) * 1000) / 10}%`
}

function main(argv: string[]): number {
  const parsed = parseArgs(argv)
  if ('help' in parsed) {
    process.stdout.write(USAGE)
    return 0
  }
  if ('error' in parsed) {
    process.stderr.write(`${parsed.error}\n\n${USAGE}`)
    return 2
  }
  const setsDirectory = resolve(parsed.sets)
  if (!existsSync(setsDirectory) || !statSync(setsDirectory).isDirectory()) {
    process.stderr.write(`sets 目录不存在：${setsDirectory}\n`)
    return 1
  }
  const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
  const namespaces: Array<{ prefix: string, metrics: NamespaceOptimizationMetrics }> = []
  const violations: OptimizationBudgetViolation[] = []
  for (const item of built) {
    const optimized = optimizeIconArtifact(item.artifact, { checkBudget: false })
    namespaces.push({ prefix: item.prefix, metrics: optimized.metrics })
    violations.push(...checkNamespaceBudget(optimized.metrics, resolveNamespaceBudget(Object.keys(item.artifact.icons).length + Object.keys(item.artifact.aliases ?? {}).length)))
  }
  const derivedPath = resolve(parsed.derived)
  if (existsSync(derivedPath)) {
    const derived = buildDerivedNamespace(readDerivedManifestFile(derivedPath))
    const optimized = optimizeIconArtifact(derived.artifact, { checkBudget: false })
    namespaces.push({ prefix: derived.prefix, metrics: optimized.metrics })
    violations.push(...checkNamespaceBudget(optimized.metrics, resolveNamespaceBudget(Object.keys(derived.artifact.icons).length + Object.keys(derived.artifact.aliases ?? {}).length)))
  }
  const totals = sumMetrics(namespaces.map(item => item.metrics))
  const report = {
    generator: '@iconsome/iconify metrics',
    boundaries: DEFAULT_NAMESPACE_BUDGET,
    valid: violations.length === 0,
    totals,
    namespaces,
    violations,
  }
  const outPath = resolve(parsed.out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`)

  if (parsed.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  }
  else {
    process.stdout.write('namespace\ticons\tbody raw\tgzip\tbrotli\tjson raw\tjson gzip\tjson brotli\n')
    for (const item of namespaces) {
      const m = item.metrics
      process.stdout.write([
        item.prefix,
        String(m.iconCount),
        `${m.bodyRawBefore}->${m.bodyRawAfter} (${ratio(m.bodyRawBefore, m.bodyRawAfter)})`,
        `${m.bodyGzipBefore}->${m.bodyGzipAfter} (${ratio(m.bodyGzipBefore, m.bodyGzipAfter)})`,
        `${m.bodyBrotliBefore}->${m.bodyBrotliAfter} (${ratio(m.bodyBrotliBefore, m.bodyBrotliAfter)})`,
        `${m.jsonRawBefore}->${m.jsonRawAfter}`,
        `${m.jsonGzipBefore}->${m.jsonGzipAfter}`,
        `${m.jsonBrotliBefore}->${m.jsonBrotliAfter}`,
      ].join('\t'))
      process.stdout.write('\n')
    }
    process.stdout.write(`合计 ${totals.icons} 图标；报告：${parsed.out}\n`)
    if (violations.length > 0) {
      for (const violation of violations)
        process.stderr.write(`[BUDGET] ${violation.message}\n`)
    }
    else {
      process.stdout.write('预算检查通过\n')
    }
  }
  return parsed.check && violations.length > 0
    ? 1
    : 0
}

process.exitCode = main(process.argv.slice(2))
