import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { EXAMPLE_ICONIFY_JSON } from '../src/index.ts'
import {
  checkIconBudget,
  checkNamespaceBudget,
  DEFAULT_ICON_BUDGET,
  DEFAULT_NAMESPACE_BUDGET,
  measureCompression,
  optimizeIconArtifact,
  optimizeIconBody,
  resolveNamespaceBudget,
} from '../src/optimize.ts'

test('optimizes icon bodies, combines same-style paths and measures compression', () => {
  const body = '<path d="M0 0 L0.004 0 L10 0 L10 10 L0 10 Z" fill="currentColor"/><path d="M20 20 L20.001 20 L24 20 L24 24 L20 24 Z" fill="currentColor"/>'
  const result = optimizeIconBody(body, { precision: 2, tolerance: 0.05 })
  assert.equal(result.metrics.pathsBefore, 2)
  assert.equal(result.metrics.pathsAfter, 1)
  assert.equal((result.body.match(/<path /g) ?? []).length, 1)
  assert.ok(result.metrics.bodyRawAfter < result.metrics.bodyRawBefore)
  assert.ok(result.metrics.bodyGzipAfter > 0)
  assert.ok(result.metrics.bodyBrotliAfter > 0)
  assert.equal(result.metrics.maxDecimalsAfter, 0)
  assert.match(result.body, /fill="currentColor"/)
  assert.equal(result.body.includes(' L0.004 '), false)
})

test('keeps distinct styles separate while optimizing each path', () => {
  const body = '<path d="M0 0 L10 0 L10 10" fill="none" stroke="currentColor"/><path d="M0 0 L10 0 L10 10" fill="currentColor"/>'
  const result = optimizeIconBody(body)
  assert.equal(result.metrics.pathsAfter, 2)
  assert.equal((result.body.match(/<path /g) ?? []).length, 2)
})

test('optimizes iconify artifacts and enforces compression budgets', () => {
  const optimized = optimizeIconArtifact(EXAMPLE_ICONIFY_JSON)
  assert.equal(optimized.metrics.prefix, 'example')
  assert.equal(optimized.metrics.iconCount, 2)
  assert.ok(optimized.metrics.bodyRawAfter <= optimized.metrics.bodyRawBefore)
  assert.ok(optimized.metrics.jsonBrotliAfter > 0)
  assert.ok(optimized.metrics.jsonGzipAfter > 0)
  assert.deepEqual(checkNamespaceBudget(optimized.metrics), [])

  assert.throws(
    () => optimizeIconArtifact(EXAMPLE_ICONIFY_JSON, {
      budget: { maxBodyRawBytes: 1 },
    }),
    /预算超限/,
  )

  const metrics = optimized.metrics.icons.check!
  const iconViolations = checkIconBudget('example', 'check', metrics, {
    ...DEFAULT_ICON_BUDGET,
    maxPaths: 0,
    maxCommands: 1,
  })
  assert.ok(iconViolations.some(v => v.metric === 'paths'))
  assert.ok(iconViolations.some(v => v.metric === 'commands'))
  assert.ok(iconViolations.every(v => v.icon === 'check' && v.namespace === 'example'))

  const namespaceViolations = checkNamespaceBudget({
    ...optimized.metrics,
    jsonRawAfter: DEFAULT_NAMESPACE_BUDGET.maxNamespaceRawBytes + 1,
  })
  assert.ok(namespaceViolations.some(v => v.metric === 'jsonRawBytes' && v.icon === null))
})

test('scales namespace JSON budgets with icon count', () => {
  const small = resolveNamespaceBudget(2)
  assert.equal(small.maxNamespaceRawBytes, DEFAULT_NAMESPACE_BUDGET.maxNamespaceRawBytes)
  const large = resolveNamespaceBudget(2789)
  assert.ok(large.maxNamespaceRawBytes > DEFAULT_NAMESPACE_BUDGET.maxNamespaceRawBytes)
  assert.ok(large.maxNamespaceGzipBytes > DEFAULT_NAMESPACE_BUDGET.maxNamespaceGzipBytes)
  assert.ok(large.maxNamespaceBrotliBytes > DEFAULT_NAMESPACE_BUDGET.maxNamespaceBrotliBytes)
})

test('measureCompression returns raw, gzip and brotli byte lengths', () => {
  const text = '<path d="M0 0H10V10H0Z"/>'.repeat(20)
  const metrics = measureCompression(text)
  assert.equal(metrics.rawBytes, text.length)
  assert.ok(metrics.gzipBytes < metrics.rawBytes)
  assert.ok(metrics.brotliBytes < metrics.rawBytes)
})

const METRICS_CLI = fileURLToPath(new URL('../src/metrics-cli.ts', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))

function runMetricsCli(args: string[]) {
  return spawnSync(process.execPath, [METRICS_CLI, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
}

test('metrics CLI writes a valid JSON report and exits non-zero for missing sets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iconsome-metrics-'))
  try {
    const out = join(dir, 'metrics.json')
    const ok = runMetricsCli([
      '--sets',
      'sets',
      '--out',
      out,
      '--json',
    ])
    assert.equal(ok.status, 0, ok.stderr)
    const report = JSON.parse(readFileSync(out, 'utf8'))
    assert.equal(report.valid, true)
    assert.equal(report.namespaces.length, 2)
    const carbon = report.namespaces.find((namespace: { prefix: string }) => namespace.prefix === 'carbon')
    assert.ok(carbon)
    assert.equal(carbon.metrics.iconCount, 2789)
    assert.match(ok.stdout, /"valid": true/)
    const help = runMetricsCli(['--help'])
    assert.equal(help.status, 0)
    assert.match(help.stdout, /用法：metrics/)
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
  const missing = runMetricsCli([
    '--sets',
    join(tmpdir(), 'missing-iconsome-sets'),
  ])
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /sets 目录不存在/)
})
