import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  buildDerivedNamespace,
  parseDerivedManifest,
  writeDerivedNamespace,
} from '../src/derived.ts'

const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))

const MANIFEST = {
  format: 'iconsome-derived',
  formatVersion: 1,
  prefix: 'derived',
  version: '0.1.0+abcd',
  glyphs: {
    wide: {
      body: '<path d="M0 0H50V24H0Z" fill="currentColor"/>',
      width: 50,
      height: 24,
      expression: 'row(example:check, interface:heart, gap=2)',
    },
    square: {
      body: '<path d="M0 0H24V24H0Z" fill="currentColor"/>',
      expression: 'example:check',
    },
  },
}

function runCli(args: string[]) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  })
}

test('builds an Iconify namespace from a derived manifest', () => {
  const parsed = parseDerivedManifest(MANIFEST)
  assert.equal(parsed.prefix, 'derived')
  assert.deepEqual(Object.keys(parsed.glyphs), ['square', 'wide'])
  const built = buildDerivedNamespace(MANIFEST)
  assert.equal(built.prefix, 'derived')
  assert.equal(built.artifact.width, 24)
  assert.equal(built.artifact.height, 24)
  assert.equal(built.artifact.icons.wide?.width, 50)
  assert.equal(built.artifact.icons.square?.width, undefined)
  assert.equal(built.artifact.info?.total, 2)
  assert.equal(built.artifact.info?.version, '0.1.0+abcd')
  assert.match(built.preview.icons.find(icon => icon.name === 'wide')?.svg ?? '', /^<svg /)
  assert.throws(() => parseDerivedManifest({ ...MANIFEST, format: 'wrong' }), /format/)
  assert.throws(() => buildDerivedNamespace({ ...MANIFEST, glyphs: {} }), /至少需要包含 1 个/)
})

test('writes derived namespace files and exposes the iconify derived CLI', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iconsome-derived-'))
  try {
    const manifestPath = join(dir, 'registry.json')
    writeFileSync(manifestPath, JSON.stringify(MANIFEST))
    const written = writeDerivedNamespace(MANIFEST, join(dir, 'out'))
    assert.equal(written.namespace.prefix, 'derived')
    assert.match(readFileSync(written.iconifyJsonPath, 'utf8'), /"prefix": "derived"/)

    const cliOut = join(dir, 'cli-out')
    const result = runCli([
      'derived',
      manifestPath,
      '--out',
      cliOut,
      '--name',
      'My Derived',
      '--json',
    ])
    assert.equal(result.status, 0, result.stderr)
    const summary = JSON.parse(result.stdout) as { prefix: string, iconCount: number, iconifyJson: string }
    assert.equal(summary.prefix, 'derived')
    assert.equal(summary.iconCount, 2)
    const artifact = JSON.parse(readFileSync(summary.iconifyJson, 'utf8')) as { info: { name: string }, icons: Record<string, unknown> }
    assert.equal(artifact.info.name, 'My Derived')
    assert.equal(Object.keys(artifact.icons).length, 2)

    const missing = runCli([
      'derived',
      join(dir, 'missing.json'),
    ])
    assert.equal(missing.status, 1)
    const help = runCli(['derived', '--help'])
    assert.equal(help.status, 0)
    assert.match(help.stdout, /用法：iconify derived/)
  }
  finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
