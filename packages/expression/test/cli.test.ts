import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const SETS_ROOT = fileURLToPath(new URL('../../../sets/', import.meta.url))

function runCli(args: string[]) {
  return spawnSync(process.execPath, [
    CLI_PATH,
    ...args,
  ], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  })
}

test('cli evaluates expressions to SVG and JSON', () => {
  const svgResult = runCli([
    'eval',
    'overlay(carbon:checkmark, carbon:favorite)',
    '--sets',
    SETS_ROOT,
  ])
  assert.equal(svgResult.status, 0, svgResult.stderr)
  assert.match(svgResult.stdout, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><path /)
  assert.equal((svgResult.stdout.match(/<path /g) ?? []).length, 2)

  const jsonResult = runCli([
    'eval',
    'row(carbon:checkmark, carbon:favorite, gap=2)',
    '--sets',
    SETS_ROOT,
    '--json',
  ])
  assert.equal(jsonResult.status, 0, jsonResult.stderr)
  const parsed = JSON.parse(jsonResult.stdout) as { source: string, width: number, height: number, references: unknown[] }
  assert.equal(parsed.source, 'row(carbon:checkmark, carbon:favorite, gap=2)')
  assert.equal(parsed.width, 50)
  assert.equal(parsed.height, 24)
  assert.equal(parsed.references.length, 2)

  const failed = runCli([
    'eval',
    'unknownop(carbon:checkmark)',
    '--sets',
    SETS_ROOT,
  ])
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /未知的造字操作/)

  const usage = runCli(['eval'])
  assert.equal(usage.status, 2)
  assert.match(usage.stderr, /缺少表达式/)
})

test('cli derives glyphs, supports closure, checks drift and overwrites', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iconsome-derive-cli-'))
  try {
    const manifestPath = join(dir, 'derived.json')
    const first = runCli([
      'derive',
      'heart-check',
      'row(carbon:checkmark, carbon:favorite, gap=2)',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
      '--json',
    ])
    assert.equal(first.status, 0, first.stderr)
    const firstJson = JSON.parse(first.stdout) as { reference: string, width: number, height: number, version: string }
    assert.equal(firstJson.reference, 'derived:heart-check')
    assert.equal(firstJson.width, 50)
    assert.equal(firstJson.height, 24)
    assert.ok(firstJson.version)
    assert.equal(existsSync(manifestPath), true)

    const second = runCli([
      'derive',
      'marked-arrow',
      'row(derived:heart-check, carbon:arrow-right, gap=2)',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
    ])
    assert.equal(second.status, 0, second.stderr)
    assert.match(second.stdout, /\[DERIVED\] derived:marked-arrow/)

    const check = runCli([
      'derive',
      '--check',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
    ])
    assert.equal(check.status, 0, check.stderr)
    assert.match(check.stdout, /派生字清单校验通过：2 个派生字/)

    const duplicate = runCli([
      'derive',
      'heart-check',
      'carbon:checkmark',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
    ])
    assert.equal(duplicate.status, 1)
    assert.match(duplicate.stderr, /已存在/)

    const overwrite = runCli([
      'derive',
      'heart-check',
      'carbon:favorite',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
      '--overwrite',
    ])
    assert.equal(overwrite.status, 0, overwrite.stderr)

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      glyphs: Record<string, { references: Array<{ namespaceVersion: string | null }> }>
    }
    manifest.glyphs['heart-check']!.references[0]!.namespaceVersion = '0.0.0'
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
    const stale = runCli([
      'derive',
      '--check',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
    ])
    assert.equal(stale.status, 1)
    assert.match(stale.stderr, /\[STALE\] derived:heart-check/)
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('cli eval resolves derived glyph definitions and their semantic anchors', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iconsome-derived-eval-'))
  try {
    const manifestPath = join(dir, 'derived.json')
    const semanticsPath = join(dir, 'semantics.json')
    writeFileSync(semanticsPath, JSON.stringify({
      senses: [
        {
          id: 'emotion.love-check',
          labels: { zh: '心形勾选', en: 'heart check' },
          roles: ['symbol', 'marker'],
        },
      ],
      roles: ['marker', 'symbol'],
      anchors: ['center'],
    }))
    const derived = runCli([
      'derive',
      'heart-check',
      'row(carbon:checkmark, carbon:favorite, gap=2)',
      '--sets',
      SETS_ROOT,
      '--manifest',
      manifestPath,
      '--semantics',
      semanticsPath,
    ])
    assert.equal(derived.status, 0, derived.stderr)

    const direct = runCli([
      'eval',
      'derived:heart-check',
      '--sets',
      SETS_ROOT,
      '--derived',
      manifestPath,
      '--json',
    ])
    assert.equal(direct.status, 0, direct.stderr)
    const parsed = JSON.parse(direct.stdout) as { width: number, height: number, references: unknown[] }
    assert.equal(parsed.width, 50)
    assert.equal(parsed.height, 24)
    assert.equal(parsed.references.length, 2)

    const combined = runCli([
      'eval',
      'row(derived:heart-check, carbon:arrow-right, gap=2)',
      '--sets',
      SETS_ROOT,
      '--derived',
      manifestPath,
      '--json',
    ])
    assert.equal(combined.status, 0, combined.stderr)
    assert.equal((JSON.parse(combined.stdout) as { width: number }).width, 76)

    const anchorAllowed = runCli([
      'eval',
      'mark(derived:heart-check, carbon:checkmark, anchor=center)',
      '--sets',
      SETS_ROOT,
      '--derived',
      manifestPath,
    ])
    assert.equal(anchorAllowed.status, 0, anchorAllowed.stderr)
    const anchorRejected = runCli([
      'eval',
      'mark(derived:heart-check, carbon:checkmark, anchor=bottom-right)',
      '--sets',
      SETS_ROOT,
      '--derived',
      manifestPath,
    ])
    assert.equal(anchorRejected.status, 1)
    assert.match(anchorRejected.stderr, /anchor-not-allowed|锚点/)

    const explicit = runCli([
      'eval',
      'derived:heart-check',
      '--sets',
      SETS_ROOT,
      '--derived',
      manifestPath,
    ])
    assert.equal(explicit.status, 0, explicit.stderr)
    const missing = runCli([
      'eval',
      'derived:heart-check',
      '--sets',
      SETS_ROOT,
      '--derived',
      'derived/missing.json',
    ])
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /派生字清单不存在/)
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
